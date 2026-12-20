import { NextResponse } from 'next/server';
import { DISTRICTS, EXTRA_PLACES, MAP_CENTER, distanceKm } from '@/lib/geo';
import { db } from '@/lib/server/db';
import { getCurrentUser } from '@/lib/server/session';
import { rateLimit } from '@/lib/server/ratelimit';
import { handle } from '@/lib/server/guard';
import { ingestAll } from '@/lib/server/ingest';
import type {
  EnvironmentSnapshot,
  Reading,
  RiskLevel,
  RiverQuality,
  RiverStationArsenic,
} from '@/types/incident';

type Point = [number, number];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toReading(r: Record<string, any>, from: Point): Reading {
  return {
    kind: r.kind,
    stationId: r.station_id,
    name: r.name,
    coordinates: [r.lat, r.lng],
    value: r.value,
    level: r.level,
    observedAt: r.observed_at.toISOString(),
    distanceKm: Math.round(distanceKm(from, [r.lat, r.lng])),
  };
}

// Surface-water arsenic standard: 0.01 mg/L. "<x" means below the detection limit x.
function arsenicLevel(raw: string | null): RiskLevel | null {
  if (!raw) return null;
  const censored = raw.startsWith('<');
  const v = Number.parseFloat(censored ? raw.slice(1) : raw);
  if (Number.isNaN(v)) return null;
  if (censored) return v <= 0.01 ? 'low' : 'medium';
  return v <= 0.01 ? 'low' : 'high';
}

const NEARBY_KM = 40;

// Station districts come from the report text, e.g. "ต.เวียงชัย อ.เวียงชัย" (อ.เมือง = Chiang Rai city)
function placeOf(location: string): { district: string; at: Point } | null {
  const m = location.match(/อ\.(\S+)/);
  if (!m) return null;
  const name = m[1] === 'เมือง' ? 'เมืองเชียงราย' : m[1];
  const at = DISTRICTS[name] ?? EXTRA_PLACES[name];
  return at ? { district: name, at } : null;
}
const STALE_DAYS = 75;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildRiverQuality(rows: Record<string, any>[], from: Point): RiverQuality | null {
  const sampled = rows.filter((r) => r.value !== null);
  if (!sampled.length) return null;
  const latest = sampled.reduce((a, b) => (b.round > a.round ? b : a));
  const byStation = new Map<string, Record<string, any>[]>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  for (const r of rows) byStation.set(r.station_id, [...(byStation.get(r.station_id) ?? []), r]);
  const station = (id: string): RiverStationArsenic | null => {
    const rs = byStation.get(id);
    if (!rs) return null;
    const last = rs.filter((r) => r.value !== null).sort((a, b) => b.round - a.round)[0];
    const place = placeOf(rs[0].location);
    if (!place) return null;
    return {
      stationId: id,
      river: rs[0].river,
      location: rs[0].location,
      arsenic: last?.value ?? null,
      month: last?.sample_month ?? null,
      level: arsenicLevel(last?.value ?? null),
      district: place.district,
      distanceKm: Math.round(distanceKm(from, place.at)),
    };
  };
  const stations = [...byStation.keys()]
    .map(station)
    .filter((s): s is RiverStationArsenic => s !== null)
    .sort((a, b) => a.distanceKm - b.distanceKm);
  // Stations with no result this year can't inform anyone; report them separately
  const withData = stations.filter((s) => s.arsenic !== null);
  const close = withData.filter((s) => s.distanceKm <= NEARBY_KM).slice(0, 3);
  const exceeding = sampled
    .filter((r) => r.round === latest.round && arsenicLevel(r.value) === 'high')
    .map((r) => station(r.station_id))
    .filter((s): s is RiverStationArsenic => s !== null);
  const [y, m] = (latest.sample_month as string).split('-').map(Number);
  return {
    month: latest.sample_month,
    round: latest.round,
    reportDate: latest.report_date ?? null,
    stale: Date.now() - Date.UTC(y, m, 1) > STALE_DAYS * 86_400_000,
    nearby: close.length ? close : withData.slice(0, 1),
    notSampled: stations.filter((s) => s.arsenic === null && s.distanceKm <= NEARBY_KM),
    nearbyIsFar: close.length === 0,
    exceeding,
    stationsChecked: new Set(
      sampled.filter((r) => r.round === latest.round).map((r) => r.station_id),
    ).size,
  };
}

export const GET = handle(async (req: Request) => {
  rateLimit(req, 'environment', 60, 60_000);
  const q = new URL(req.url).searchParams;
  const qLat = Number(q.get('lat'));
  const qLng = Number(q.get('lng'));
  const from: Point =
    q.has('lat') && q.has('lng') && qLat >= 5 && qLat <= 25 && qLng >= 90 && qLng <= 110
      ? [qLat, qLng]
      : MAP_CENTER;
  await ingestAll();
  const isAdmin = (await getCurrentUser())?.role === 'admin';
  const [readings, water, runs, river] = await Promise.all([
    db.query('SELECT * FROM readings'),
    db.query('SELECT subdistrict, level, note, updated_at FROM water_status ORDER BY subdistrict'),
    db.query('SELECT source, last_run_at, ok, message FROM ingest_runs ORDER BY source'),
    db.query(
      "SELECT station_id, round, river, location, sample_month, value, to_char(report_date, 'YYYY-MM-DD') AS report_date FROM river_arsenic",
    ),
  ]);
  const all = readings.rows.map((r) => toReading(r, from));
  const snapshot: EnvironmentSnapshot = {
    riverQuality: buildRiverQuality(river.rows, from),
    pm25:
      all.filter((r) => r.kind === 'pm25').sort((a, b) => a.distanceKm - b.distanceKm)[0] ?? null,
    waterLevels: all
      .filter((r) => r.kind === 'water_level' && r.distanceKm <= NEARBY_KM)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 5),
    // Tambon statuses are maintained for Mae Suai only
    waterStatus: (distanceKm(from, MAP_CENTER) <= NEARBY_KM ? water.rows : []).map((w) => ({
      subdistrict: w.subdistrict,
      level: w.level,
      note: w.note,
      updatedAt: w.updated_at.toISOString(),
    })),
    // Ingest status and error messages are internal: admins only
    sources: (isAdmin ? runs.rows : []).map((r) => ({
      source: r.source,
      lastRunAt: r.last_run_at.toISOString(),
      ok: r.ok,
      message: r.message ?? undefined,
    })),
  };
  return NextResponse.json(snapshot);
});

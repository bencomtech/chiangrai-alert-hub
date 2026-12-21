import { readFileSync } from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import tls from 'node:tls';
import { PROVINCE_BBOX, inProvince, nearestTambon } from '@/lib/geo';
import { db } from './db';
import { notifyOfficers } from './notify';
import { fetchLatestPcdReport } from './pcdRivers';
import type { RiskLevel } from '@/types/incident';

const TTL_MS = 15 * 60 * 1000;
// The PCD report is a ~1 MB PDF published about monthly
const SOURCE_TTL_MS: Record<string, number> = { pcd_rivers: 6 * 60 * 60 * 1000 };

// air4thai.pcd.go.th does not send its intermediate certificate (Let's Encrypt YR1), so Node
// cannot verify the chain. We keep verification on and supply the missing intermediate.
let air4thaiCa: string[] | null = null;
function getJsonWithIntermediate(url: string, ms: number): Promise<unknown> {
  air4thaiCa ??= [
    ...tls.rootCertificates,
    readFileSync(path.join(process.cwd(), 'src/lib/server/certs/lets-encrypt-yr1.pem'), 'utf8'),
    readFileSync(path.join(process.cwd(), 'src/lib/server/certs/lets-encrypt-root-yr.pem'), 'utf8'),
  ];
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca: air4thaiCa!, timeout: ms }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        resolve(getJsonWithIntermediate(new URL(res.headers.location, url).toString(), ms));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`${url} -> HTTP ${res.statusCode}`));
        return;
      }
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function fetchJson(url: string, ms = 20000) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(ms), cache: 'no-store' });
      if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

async function upsertReading(r: {
  kind: 'pm25' | 'water_level';
  stationId: string;
  name: string;
  lat: number;
  lng: number;
  value: number | null;
  level: RiskLevel;
  observedAt: string;
}) {
  await db.query(
    `INSERT INTO readings (kind, station_id, name, lat, lng, value, level, observed_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (kind, station_id) DO UPDATE SET
       name=$3, lat=$4, lng=$5, value=$6, level=$7, observed_at=$8, fetched_at=now()`,
    [r.kind, r.stationId, r.name, r.lat, r.lng, r.value, r.level, r.observedAt],
  );
}

// Thai PM2.5 24h bands: <=37.5 good, <=75 affects sensitive groups, above affects everyone
const pmLevel = (v: number): RiskLevel => (v <= 37.5 ? 'low' : v <= 75 ? 'medium' : 'high');

async function ingestAir4Thai() {
  const data = (await getJsonWithIntermediate(
    'https://air4thai.pcd.go.th/services/getNewAQI_JSON.php',
    20000,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  )) as { stations: Record<string, any>[] };
  let n = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const s of data.stations as Record<string, any>[]) {
    const lat = Number(s.lat);
    const lng = Number(s.long);
    if (!inProvince(lat, lng)) continue;
    const value = Number(s.AQILast?.PM25?.value);
    if (!Number.isFinite(value) || value < 0) continue;
    await upsertReading({
      kind: 'pm25',
      stationId: s.stationID,
      name: s.nameTH,
      lat,
      lng,
      value,
      level: pmLevel(value),
      observedAt: new Date(`${s.AQILast.date}T${s.AQILast.time}:00+07:00`).toISOString(),
    });
    n++;
  }
  return `${n} สถานีวัดฝุ่น`;
}

async function ingestThaiWater() {
  const data = await fetchJson(
    'https://api-v3.thaiwater.net/api/v1/thaiwater30/public/waterlevel_load',
    45000,
  );
  let n = 0;
  let created = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const r of data.waterlevel_data.data as Record<string, any>[]) {
    const st = r.station;
    if (!st || r.geocode?.province_name?.th !== 'เชียงราย') continue;
    const lat = Number(st.tele_station_lat);
    const lng = Number(st.tele_station_long);
    const msl = Number(r.waterlevel_msl);
    // situation_level: 4 = high water, 5 = overflowing banks
    const lvl: RiskLevel =
      r.situation_level >= 5 ? 'high' : r.situation_level === 4 ? 'medium' : 'low';
    const observed = new Date(`${r.waterlevel_datetime.replace(' ', 'T')}:00+07:00`);
    const name = st.tele_station_name.th as string;
    await upsertReading({
      kind: 'water_level',
      stationId: String(st.id),
      name,
      lat,
      lng,
      value: Number.isFinite(msl) ? msl : null,
      level: lvl,
      observedAt: observed.toISOString(),
    });
    n++;
    const place = lvl !== 'low' ? nearestTambon(lat, lng) : null;
    if (place) {
      const thaiDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(
        observed,
      );
      const { district, tambon: sub } = place;
      const desc = `สถานี${name} ระดับน้ำ ${Number.isFinite(msl) ? msl.toFixed(2) : '-'} ม.รทก. อยู่ในระดับ${lvl === 'high' ? 'ล้นตลิ่ง' : 'น้ำมาก'} ควรแจ้งเตือนชุมชนริมน้ำ`;
      const open = await db.query<{ id: string; risk_level: RiskLevel }>(
        `SELECT id, risk_level FROM incidents
         WHERE source_ref LIKE $1 AND status <> 'resolved'
         ORDER BY reported_at DESC LIMIT 1`,
        [`thaiwater:${st.id}:%`],
      );
      if (open.rows[0]) {
        const escalated = open.rows[0].risk_level !== 'high' && lvl === 'high';
        await db.query(
          `UPDATE incidents SET risk_level = $1, description = $2 WHERE id = $3`,
          [lvl, desc, open.rows[0].id],
        );
        if (escalated) {
          await notifyOfficers(
            district,
            sub,
            `🌊 น้ำล้นตลิ่ง (ยกระดับ): สถานี${name} ต.${sub} อ.${district}`,
          );
        }
      } else {
        const res = await db.query(
          `INSERT INTO incidents (type, title, district, subdistrict, lat, lng, risk_level, source, source_ref, description, reported_at)
           VALUES ('flood',$1,$2,$3,$4,$5,$6,'สถานีวัดระดับน้ำ ThaiWater',$7,$8,$9)
           ON CONFLICT (source_ref) DO NOTHING RETURNING id`,
          [
            `ระดับน้ำสูง ${name}`,
            district,
            sub,
            lat,
            lng,
            lvl,
            `thaiwater:${st.id}:${thaiDay}`,
            desc,
            observed.toISOString(),
          ],
        );
        created += res.rowCount ?? 0;
        if (res.rowCount) {
          await notifyOfficers(
            district,
            sub,
            `🌊 ${lvl === 'high' ? 'น้ำล้นตลิ่ง' : 'ระดับน้ำสูง'}: สถานี${name} ต.${sub} อ.${district}`,
          );
        }
      }
    }
  }
  return `${n} สถานีวัดน้ำ, สร้างงานใหม่ ${created}`;
}

async function ingestFirms() {
  const key = process.env.FIRMS_MAP_KEY;
  if (!key) return 'ข้ามการดึงข้อมูล (ยังไม่ได้ตั้งค่า FIRMS_MAP_KEY)';
  const b = PROVINCE_BBOX;
  const res = await fetch(
    `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${key}/VIIRS_SNPP_NRT/${b.west},${b.south},${b.east},${b.north}/1`,
    { signal: AbortSignal.timeout(30000), cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`FIRMS HTTP ${res.status}`);
  const [head, ...lines] = (await res.text()).trim().split('\n');
  const cols = head.split(',');
  const idx = (c: string) => cols.indexOf(c);
  let created = 0;
  const byTambon = new Map<string, { district: string; sub: string; n: number }>();
  const confRank = (l: string) => ({ h: 0, n: 1 })[l.split(',')[cols.indexOf('confidence')] as 'h' | 'n'] ?? 2;
  for (const line of lines.sort((x, y) => confRank(x) - confRank(y)).slice(0, 500)) {
    const f = line.split(',');
    const lat = Number(f[idx('latitude')]);
    const lng = Number(f[idx('longitude')]);
    const place = nearestTambon(lat, lng);
    if (!place) continue;
    const conf = f[idx('confidence')];
    const date = f[idx('acq_date')];
    const time = f[idx('acq_time')];
    const risk: RiskLevel = conf === 'h' ? 'high' : conf === 'n' ? 'medium' : 'low';
    const { district, tambon: sub } = place;
    const r = await db.query(
      `INSERT INTO incidents (type, title, district, subdistrict, lat, lng, risk_level, source, source_ref, description, reported_at)
       VALUES ('hotspot',$1,$2,$3,$4,$5,$6,'ดาวเทียมตรวจจับความร้อน (NASA FIRMS)',$7,$8,$9)
       ON CONFLICT (source_ref) DO NOTHING`,
      [
        `พบจุดความร้อน ต.${sub} อ.${district}`,
        district,
        sub,
        lat,
        lng,
        risk,
        `firms:${lat}:${lng}:${date}:${time}`,
        'ดาวเทียมตรวจพบจุดความร้อน ควรลงตรวจสอบว่าเป็นไฟป่า การเผา หรือไม่',
        new Date(
          `${date}T${time.padStart(4, '0').replace(/(\d\d)(\d\d)/, '$1:$2')}:00Z`,
        ).toISOString(),
      ],
    );
    created += r.rowCount ?? 0;
    if (r.rowCount) {
      const k = `${district}/${sub}`;
      const cur = byTambon.get(k) ?? { district, sub, n: 0 };
      cur.n += 1;
      byTambon.set(k, cur);
    }
  }
  // One summary per tambon keeps LINE message volume low in burning season
  for (const t of byTambon.values()) {
    await notifyOfficers(t.district, t.sub, `🔥 พบจุดความร้อนใหม่ ${t.n} จุด ต.${t.sub} อ.${t.district}`);
  }
  return `จุดความร้อนใหม่ ${created}`;
}

async function ingestRiverArsenic() {
  const { rounds, reportDate } = await fetchLatestPcdReport();
  if (!rounds.length) throw new Error('PCD report: no arsenic rows parsed (format changed?)');
  for (const r of rounds) {
    await db.query(
      `INSERT INTO river_arsenic (station_id, round, river, location, sample_month, value, report_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (station_id, round) DO UPDATE SET
         river=$3, location=$4, sample_month=$5, value=$6, report_date=$7, fetched_at=now()`,
      [r.stationId, r.round, r.river, r.location, r.month, r.value, reportDate],
    );
  }
  return `สารหนูแม่น้ำ ${rounds.length} ค่า (รายงาน PCD ณ ${reportDate ?? 'ไม่ทราบวันที่'})`;
}

const SOURCES: Record<string, () => Promise<string>> = {
  pcd_rivers: ingestRiverArsenic,
  air4thai: ingestAir4Thai,
  thaiwater: ingestThaiWater,
  firms: ingestFirms,
};

async function runSource(name: string) {
  try {
    const message = await SOURCES[name]();
    await db.query(
      `INSERT INTO ingest_runs (source, last_run_at, ok, message) VALUES ($1, now(), true, $2)
       ON CONFLICT (source) DO UPDATE SET last_run_at=now(), ok=true, message=$2`,
      [name, message],
    );
  } catch (e) {
    console.error(`ingest ${name} failed`, e);
    await db.query(
      `INSERT INTO ingest_runs (source, last_run_at, ok, message) VALUES ($1, now(), false, $2)
       ON CONFLICT (source) DO UPDATE SET last_run_at=now(), ok=false, message=$2`,
      [name, String(e instanceof Error ? e.message : e).slice(0, 300)],
    );
  }
}

const running = new Set<string>();

export async function ingestAll(force = false, wait = false) {
  const { rows } = await db.query('SELECT source, last_run_at, ok FROM ingest_runs');
  const last = new Map(rows.map((r) => [r.source as string, r]));
  const due = Object.keys(SOURCES).filter((s) => {
    const r = last.get(s);
    return (
      force ||
      !r ||
      Date.now() - r.last_run_at.getTime() > (r.ok ? (SOURCE_TTL_MS[s] ?? TTL_MS) : 60_000)
    );
  });
  const first = due.filter((s) => !last.has(s));
  // Serverless freezes background work once a response is sent, so visitor requests only fetch
  // sources that have never run; the scheduled cron keeps everything else fresh.
  const jobs = (force || wait ? due : first)
    .filter((s) => !running.has(s))
    .map((s) => {
      running.add(s);
      return runSource(s).finally(() => running.delete(s));
    });
  if (first.length || force || wait) await Promise.all(jobs);
}

'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CircleHelp,
  OctagonAlert,
  TriangleAlert,
  ChevronDown,
  Droplets,
  LocateFixed,
  MapPin,
  Megaphone,
  ShieldCheck,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import IncidentMap from '@/components/IncidentMap';
import { RISK_STYLE, StatusBadge, TYPE_ICON, TYPE_LABEL } from '@/components/StatusBadge';
import { apiFetch, currentPosition, locate as getLocation, shrinkImage, usePolling } from '@/lib/client/api';
import { formatSmartDateTime, formatTime, formatToday } from '@/lib/format';
import IncidentDetailModal from '@/components/IncidentDetailModal';
import { DISTRICTS, nearestDistrict, tambonsOf } from '@/lib/geo';
import { TAMBONS } from '@/lib/tambons';
import type {
  EnvironmentSnapshot,
  Incident,
  IncidentType,
  RiskLevel,
  SessionUser,
} from '@/types/incident';

const AIR_ADVICE: Record<RiskLevel, string> = {
  low: 'ออกกำลังกลางแจ้งได้ตามปกติ',
  medium: 'กลุ่มเสี่ยงควรใส่หน้ากาก',
  high: 'ทุกคนควรใส่หน้ากาก งดอยู่กลางแจ้ง',
};
const TONE_WORD: Record<RiskLevel, string> = {
  low: 'ปลอดภัย',
  medium: 'เฝ้าระวัง',
  high: 'อันตราย',
};
const TONE_UI = {
  low: { bg: 'bg-emerald-50 text-emerald-900', icon: CheckCircle2, ic: 'text-emerald-600' },
  medium: { bg: 'bg-amber-50 text-amber-900', icon: TriangleAlert, ic: 'text-amber-500' },
  high: { bg: 'bg-red-50 text-red-900', icon: OctagonAlert, ic: 'text-red-600' },
  none: { bg: 'bg-slate-100 text-slate-700', icon: CircleHelp, ic: 'text-slate-400' },
};

function StatusHead({
  title,
  icon,
  tone,
  word,
  line,
}: {
  title: string;
  icon: React.ReactNode;
  tone: RiskLevel | 'none';
  word: string;
  line: string;
}) {
  const t = TONE_UI[tone];
  const Icon = t.icon;
  return (
    <div className={`flex items-center gap-3 px-4 py-4 transition-colors duration-500 ${t.bg} ${word === 'กำลังโหลด' ? 'animate-pulse' : ''}`}>
      <Icon size={44} strokeWidth={2} className={`shrink-0 ${t.ic}`} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-medium opacity-75">
          {icon} {title}
        </p>
        <p className="text-2xl font-bold leading-tight">{word}</p>
        {line && <p className="text-sm leading-snug">{line}</p>}
      </div>
    </div>
  );
}

const WATER_LABEL: Record<RiskLevel, string> = {
  low: 'ปลอดภัย',
  medium: 'เฝ้าระวัง',
  high: 'งดใช้ดื่ม',
};
const monthLabel = (ym: string | null) =>
  ym
    ? new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('th-TH', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const ARSENIC_LABEL: Record<RiskLevel, string> = {
  low: 'ไม่เกินมาตรฐาน',
  medium: 'ใกล้มาตรฐาน',
  high: 'เกินมาตรฐาน',
};
const RIVER_VERDICT: Record<RiskLevel, string> = {
  low: 'ผลตรวจสารหนูอยู่ในเกณฑ์',
  medium: 'ค่าสารหนูใกล้มาตรฐาน ควรติดตาม',
  high: 'พบสารหนูเกินมาตรฐาน ไม่ควรนำน้ำดิบมาดื่ม',
};

interface Loc {
  lat: number;
  lng: number;
  label: string;
}
const DEFAULT_LOC: Loc = {
  lat: DISTRICTS['เมืองเชียงราย'][0],
  lng: DISTRICTS['เมืองเชียงราย'][1],
  label: 'อ.เมืองเชียงราย',
};
const LOC_KEY = 'ms-loc';
const DEFAULT_DISTRICT = 'เมืองเชียงราย';
const RIVER_LABEL: Record<RiskLevel, string> = {
  low: 'ปกติ',
  medium: 'น้ำมาก',
  high: 'ล้นตลิ่ง',
};

const worst = (levels: RiskLevel[]): RiskLevel =>
  levels.includes('high') ? 'high' : levels.includes('medium') ? 'medium' : 'low';

export default function PublicDashboard({
  user,
  autoOpen,
}: {
  user: SessionUser | null;
  autoOpen: boolean;
}) {
  const { data: inc, reload } = usePolling<{ incidents: Incident[] }>('/api/incidents', 10000);
  const [loc, setLoc] = useState<Loc>(DEFAULT_LOC);
  const [locError, setLocError] = useState<string | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const { data: env } = usePolling<EnvironmentSnapshot>(
    `/api/environment?lat=${loc.lat.toFixed(2)}&lng=${loc.lng.toFixed(2)}`,
    60000,
  );
  const allIncidents = inc?.incidents ?? [];

  const applyPosition = async (silent: boolean) => {
    setLocBusy(true);
    if (!silent) setLocError(null);
    const r = await getLocation();
    setLocBusy(false);
    if (!('pos' in r)) {
      if (silent) return;
      return setLocError(
        r.error === 'denied'
          ? 'ถูกปิดการเข้าถึงตำแหน่ง: Safari > ตั้งค่าเว็บไซต์ > ตำแหน่ง > อนุญาต หรือเลือกอำเภอจากรายการ'
          : 'หาตำแหน่งไม่ได้ ลองใหม่หรือเลือกอำเภอจากรายการ',
      );
    }
    const [lat, lng] = r.pos;
    const near = nearestDistrict(lat, lng);
    if (near.distanceKm > 80) {
      if (!silent) setLocError('ตำแหน่งของคุณอยู่นอก จ.เชียงราย');
      return;
    }
    const next = { lat, lng, label: `ใกล้ อ.${near.name}` };
    setLoc(next);
    setLocError(null);
    localStorage.setItem(LOC_KEY, JSON.stringify(next));
    localStorage.setItem(LOC_KEY + '-auto', '1');
  };

  useEffect(() => {
    const t = setTimeout(() => {
      let hasSaved = false;
      try {
        const saved = JSON.parse(localStorage.getItem(LOC_KEY) ?? 'null');
        if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng) && saved.label) {
          setLoc(saved);
          hasSaved = true;
        }
      } catch {
        // ignore corrupt saved location
      }
      // Default to the user's own position; a saved manual choice wins
      if (!hasSaved || localStorage.getItem(LOC_KEY + '-auto') === '1') void applyPosition(true);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chooseLoc = (next: Loc) => {
    setLoc(next);
    setLocError(null);
    setVisibleCount(8);
    setIncType('all');
    localStorage.setItem(LOC_KEY, JSON.stringify(next));
    localStorage.removeItem(LOC_KEY + '-auto');
  };
  const useMyLocation = () => applyPosition(false);
  const viewDistrict = nearestDistrict(loc.lat, loc.lng).name;

  const [open, setOpen] = useState(autoOpen && !!user);
  const [detail, setDetail] = useState<Incident | null>(null);
  const [incTab, setIncTab] = useState<'active' | 'resolved'>('active');
  const [incType, setIncType] = useState<IncidentType | 'all'>('all');
  const [visibleCount, setVisibleCount] = useState(8);
  const [type, setType] = useState<IncidentType>('hotspot');
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [reportDistrict, setReportDistrict] = useState(DEFAULT_DISTRICT);
  const [sub, setSub] = useState(() => tambonsOf(DEFAULT_DISTRICT)[0]);
  const [locating, setLocating] = useState(false);
  const [desc, setDesc] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const locate = async () => {
    setLocating(true);
    setPos(await currentPosition());
    setLocating(false);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const [lat, lng] = pos ?? TAMBONS[reportDistrict][sub];
      const form = new FormData();
      form.set('type', type);
      form.set('lat', String(lat));
      form.set('lng', String(lng));
      form.set('description', desc);
      if (photo) form.set('photo', await shrinkImage(photo));
      await apiFetch('/api/incidents', { method: 'POST', body: form });
      setOpen(false);
      setDesc('');
      setPhoto(null);
      setPos(null);
      setDone(true);
      setTimeout(() => setDone(false), 5000);
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ส่งเรื่องไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const pm = env?.pm25;
  const pmLevel = pm?.level ?? 'low';
  const rq = env?.riverQuality ?? null;
  const sampled = rq?.nearby.filter((x) => x.level) ?? [];
  const arsenicVerdict = sampled.length ? worst(sampled.map((x) => x.level as RiskLevel)) : null;
  const asNum = (v: string) => (v.startsWith('<') ? parseFloat(v.slice(1)) / 2 : parseFloat(v));
  const asVals = sampled.filter((x) => x.arsenic).map((x) => ({ s: x, n: asNum(x.arsenic!) }));
  const asTop = asVals.sort((a, b) => b.n - a.n)[0];
  const riverLevel = worst(env?.waterLevels.map((w) => w.level) ?? []);
  const mine = allIncidents.filter((i) => i.mine);
  const incidents = allIncidents.filter((i) => i.district === viewDistrict);
  const activeIncidents = incidents.filter((i) => i.status !== 'resolved');
  const resolvedIncidents = incidents.filter((i) => i.status === 'resolved');
  const tabIncidents = incTab === 'active' ? activeIncidents : resolvedIncidents;
  const availableTypes = (['flood', 'hotspot', 'water_quality'] as IncidentType[]).filter((t) =>
    tabIncidents.some((i) => i.type === t),
  );
  const effectiveType = incType !== 'all' && availableTypes.includes(incType) ? incType : 'all';
  const filteredIncidents =
    effectiveType === 'all' ? tabIncidents : tabIncidents.filter((i) => i.type === effectiveType);
  const shownIncidents = filteredIncidents.slice(0, visibleCount);
  const remainingCount = filteredIncidents.length - shownIncidents.length;

  return (
    <div className="flex flex-1 flex-col bg-slate-50">
      <div className="relative flex w-full flex-1 flex-col">
        <div className="flex-1">
          <div className="bg-gradient-to-b from-navy-900 to-navy-700 pb-16 pt-5 text-white">
            <div className="mx-auto max-w-5xl px-4">
              <p className="flex items-center gap-1 text-xs text-sky-200">
                <MapPin size={12} /> จ.เชียงราย
              </p>
              <p className="mt-1 text-xl font-bold">สถานการณ์วันนี้</p>
              <p className="text-xs text-slate-300">{formatToday()}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  value={
                    DISTRICTS[loc.label.replace(/^(ใกล้ )?อ\./, '')]
                      ? loc.label.replace(/^(ใกล้ )?อ\./, '')
                      : ''
                  }
                  onChange={(e) => {
                    const c = DISTRICTS[e.target.value];
                    if (c)
                      chooseLoc({
                        lat: c[0],
                        lng: c[1],
                        label: `อ.${e.target.value}`,
                      });
                  }}
                  aria-label="เลือกอำเภอ"
                  className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white ring-1 ring-white/25"
                >
                  {Object.keys(DISTRICTS).map((d) => (
                    <option key={d} value={d} className="text-slate-900">
                      อ.{d}
                    </option>
                  ))}
                </select>
                <button
                  onClick={useMyLocation}
                  disabled={locBusy}
                  className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm ring-1 ring-white/25 hover:bg-white/20"
                >
                  <LocateFixed size={14} /> {locBusy ? 'กำลังหา...' : 'ใช้ตำแหน่งของฉัน'}
                </button>
              </div>
              {locError && <p className="mt-2 text-xs text-amber-300">{locError}</p>}
              {loc.label.startsWith('ใกล้') && (
                <p className="mt-2 text-xs text-slate-300">แสดงข้อมูลของพื้นที่ที่{loc.label}</p>
              )}
            </div>
          </div>

          <div className="stagger mx-auto -mt-12 grid max-w-5xl gap-3 px-4 pb-8 lg:grid-cols-2">
            <section className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-200">
              <StatusHead
                title="คุณภาพอากาศ"
                icon={<Wind size={18} />}
                tone={pm ? pmLevel : 'none'}
                word={pm ? TONE_WORD[pmLevel] : 'กำลังโหลด'}
                line={pm ? AIR_ADVICE[pmLevel] : ''}
              />
              {pm && (
                <div className="px-4 py-3 text-sm text-slate-500">
                  <div className="relative mb-3 h-2 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500">
                    <span
                      className="glide absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-900 shadow"
                      style={{ left: `${(Math.min(pm.value ?? 0, 150) / 150) * 100}%` }}
                    />
                  </div>
                  ฝุ่น PM2.5{' '}
                  <span className="font-semibold text-slate-800">{Math.round(pm.value ?? 0)}</span>{' '}
                  มคก./ลบ.ม.
                  <p className="mt-1 text-xs text-slate-400">
                    สถานี{pm.name} (ห่าง {pm.distanceKm} กม.) · {formatTime(pm.observedAt)}
                  </p>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-slate-200">
              <StatusHead
                title="น้ำในแม่น้ำ"
                icon={<Droplets size={18} />}
                tone={!arsenicVerdict || rq?.nearbyIsFar ? 'none' : arsenicVerdict}
                word={
                  !env
                    ? 'กำลังโหลด'
                    : !arsenicVerdict
                      ? 'ยังไม่มีข้อมูล'
                      : rq?.nearbyIsFar
                        ? 'ไม่มีจุดตรวจ'
                        : TONE_WORD[arsenicVerdict]
                }
                line={
                  !arsenicVerdict
                    ? ''
                    : rq?.nearbyIsFar
                      ? 'ไม่มีจุดตรวจสารหนูในอำเภอนี้'
                      : RIVER_VERDICT[arsenicVerdict]
                }
              />
              <div className="px-4 py-3 text-sm text-slate-700">
                {asTop && (
                  <div className="mb-3">
                    <div className="relative h-2 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500">
                      <span className="absolute left-1/2 top-[-3px] h-[14px] w-0.5 bg-slate-500" />
                      <span
                        className="glide absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-900 shadow"
                        style={{ left: `${Math.min(asTop.n / 0.02, 1) * 100}%` }}
                      />
                    </div>
                    <p className="mt-2 text-slate-500">
                      สารหนู{' '}
                      <span className="font-semibold text-slate-800">
                        {asTop.s.arsenic!.replace('<', 'น้อยกว่า ')}
                      </span>{' '}
                      มก./ล. <span className="text-xs">(ขีดกลาง = มาตรฐาน 0.01)</span>
                    </p>
                  </div>
                )}
                {arsenicVerdict && rq?.nearbyIsFar && (
                  <p className="flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${RISK_STYLE[arsenicVerdict].dot}`}
                    />
                    <span>
                      <span className="block text-xs text-slate-500">จุดตรวจใกล้สุด</span>
                      <span className="font-medium">
                        {rq.nearby[0].river} อ.{rq.nearby[0].district}
                      </span>
                      <span className="block text-xs text-slate-500">
                        ห่าง {rq.nearby[0].distanceKm} กม. ·{' '}
                        <b className="text-slate-800">{TONE_WORD[arsenicVerdict]}</b>
                      </span>
                    </span>
                  </p>
                )}
                {rq?.stale && (
                  <p className="mt-2 text-xs font-medium text-amber-700">ข้อมูลอาจไม่เป็นปัจจุบัน</p>
                )}
                {env && env.waterLevels.length > 0 && (
                  <p className="mt-2 flex items-center gap-2 text-slate-600">
                    <Waves size={16} className="text-slate-400" /> ระดับน้ำ:{' '}
                    <span className="font-semibold text-slate-800">{RIVER_LABEL[riverLevel]}</span>
                  </p>
                )}
                {rq && (
                  <details className="group mt-3 border-t border-slate-100 pt-3 text-sm text-slate-700">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-sky-700">
                      ดูรายละเอียดผลตรวจ
                      <ChevronDown size={16} className="transition group-open:rotate-180" />
                    </summary>
                    <div className="mt-2 space-y-2 text-xs">
                      <p className="text-slate-500">
                        เก็บตัวอย่าง {monthLabel(rq.month)} (รอบที่ {rq.round}) · กรมควบคุมมลพิษ
                        {rq.reportDate ? ` · รายงาน ${dayLabel(rq.reportDate)}` : ''}
                      </p>
                      {rq.nearbyIsFar && (
                        <p className="text-amber-700">ยังไม่มีจุดตรวจใกล้คุณ แสดงจุดที่ใกล้ที่สุดแทน</p>
                      )}
                      {rq.notSampled.map((st) => (
                        <p key={st.stationId} className="flex items-start gap-2">
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                          <span>
                            <span className="font-medium">
                              {st.river} อ.{st.district}
                            </span>{' '}
                            (จุด {st.stationId}): ปีนี้ไม่มีการเก็บตัวอย่าง
                          </span>
                        </p>
                      ))}
                      {rq.nearby.map((st) => (
                        <p key={st.stationId} className="flex items-start gap-2">
                          <span
                            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${st.level ? RISK_STYLE[st.level].dot : 'bg-slate-300'}`}
                          />
                          <span>
                            <span className="font-medium">
                              {st.river} อ.{st.district}
                            </span>{' '}
                            (จุด {st.stationId},{' '}
                            {st.distanceKm === 0
                              ? 'ในอำเภอเดียวกัน'
                              : `ห่างประมาณ ${st.distanceKm} กม.`}
                            ):{' '}
                            {st.arsenic && st.level
                              ? `${st.arsenic.replace('<', 'น้อยกว่า ')} มก./ล. — ${ARSENIC_LABEL[st.level]}`
                              : 'ปีนี้ไม่มีการเก็บตัวอย่าง'}
                            {st.arsenic && st.month !== rq.month
                              ? ` (${monthLabel(st.month)})`
                              : ''}
                          </span>
                        </p>
                      ))}
                      <p
                        className={
                          rq.exceeding.length ? 'font-medium text-amber-700' : 'text-slate-600'
                        }
                      >
                        ทั่ว จ.เชียงราย:{' '}
                        {rq.exceeding.length
                          ? `เกินมาตรฐาน ${rq.exceeding.length} จาก ${rq.stationsChecked} จุด (${rq.exceeding
                              .map((e) => `${e.river} อ.${e.district}`)
                              .join(', ')})`
                          : `ไม่เกินมาตรฐานทั้ง ${rq.stationsChecked} จุด`}
                      </p>
                      {env && env.waterStatus.some((w) => w.district === viewDistrict) && (
                        <div className="border-t border-slate-100 pt-2">
                          <p className="font-medium text-slate-700">น้ำดื่มรายตำบล อ.{viewDistrict} (เจ้าหน้าที่ประเมิน)</p>
                          {env.waterStatus.filter((w) => w.district === viewDistrict).map((w) => (
                            <p key={w.subdistrict} className="mt-1">
                              ต.{w.subdistrict}: {WATER_LABEL[w.level]}
                              {w.note ? ` · ${w.note}` : ''}
                            </p>
                          ))}
                        </div>
                      )}
                      <p className="text-slate-500">
                        มาตรฐานสารหนูในน้ำผิวดิน 0.01 มก./ล. เป็นผลตรวจน้ำในแม่น้ำ ไม่ใช่น้ำประปาหรือน้ำดื่ม
                      </p>
                    </div>
                  </details>
                )}
              </div>
            </section>

            {(
              <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 lg:col-span-2">
                <p className="px-4 pt-3 text-sm font-semibold text-slate-800">จุดเฝ้าระวังในพื้นที่</p>
                <div className="mt-2 h-60 sm:h-80 lg:h-96">
                  <IncidentMap
                    key={viewDistrict}
                    incidents={incidents.filter((i) => i.status !== 'resolved')}
                    center={DISTRICTS[viewDistrict]}
                    zoom={11}
                  />
                </div>
              </section>
            )}

            {mine.length > 0 && (
              <section className="lg:col-span-2">
                <p className="mb-2 px-1 text-sm font-semibold text-slate-800">เรื่องที่ฉันแจ้ง</p>
                <ul className="stagger space-y-2">
                  {mine.slice(0, 5).map((i) => (
                    <IncidentRow key={i.id} i={i} onOpen={setDetail} />
                  ))}
                </ul>
              </section>
            )}

            {(
              <section className="lg:col-span-2">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
                  <p className="text-sm font-semibold text-slate-800">เหตุการณ์ใน อ.{viewDistrict}</p>
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setIncTab('active');
                        setIncType('all');
                        setVisibleCount(8);
                      }}
                      className={`rounded-md px-2.5 py-1 transition ${
                        incTab === 'active'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      กำลังดำเนินการ ({activeIncidents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIncTab('resolved');
                        setIncType('all');
                        setVisibleCount(8);
                      }}
                      className={`rounded-md px-2.5 py-1 transition ${
                        incTab === 'resolved'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      ปิดงานแล้ว ({resolvedIncidents.length})
                    </button>
                  </div>
                </div>
                {availableTypes.length >= 2 && (
                  <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIncType('all');
                        setVisibleCount(8);
                      }}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition ${
                        effectiveType === 'all'
                          ? 'bg-navy-900 text-white ring-navy-900'
                          : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      ทั้งหมด ({tabIncidents.length})
                    </button>
                    {availableTypes.map((t) => {
                      const count = tabIncidents.filter((i) => i.type === t).length;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            setIncType(t);
                            setVisibleCount(8);
                          }}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition ${
                            effectiveType === t
                              ? 'bg-navy-900 text-white ring-navy-900'
                              : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {TYPE_LABEL[t]} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}
                {filteredIncidents.length === 0 ? (
                  <p className="rounded-xl bg-white p-4 text-center text-sm text-slate-500 ring-1 ring-slate-200">
                    {incTab === 'active' ? 'ขณะนี้ไม่มีเหตุการณ์ที่กำลังดำเนินการ' : 'ไม่มีเหตุการณ์ที่ปิดงานใน 14 วันที่ผ่านมา'}
                  </p>
                ) : (
                  <>
                    <ul className="stagger grid gap-2 lg:grid-cols-2">
                      {shownIncidents.map((i) => (
                        <IncidentRow key={i.id} i={i} onOpen={setDetail} />
                      ))}
                    </ul>
                    {remainingCount > 0 && (
                      <button
                        type="button"
                        onClick={() => setVisibleCount((c) => c + 12)}
                        className="mt-2.5 w-full rounded-xl bg-white py-2.5 text-center text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
                      >
                        ดูเพิ่มเติม (เหลืออีก {remainingCount} รายการ)
                      </button>
                    )}
                  </>
                )}
              </section>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 z-[900] border-t border-slate-200 bg-white/95 p-4 backdrop-blur">
          <div className="mx-auto max-w-xl">
            {done && (
              <p className="mb-2 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-50 py-2 text-sm font-medium text-emerald-700">
                <ShieldCheck size={16} /> ส่งเรื่องแล้ว เจ้าหน้าที่จะรีบตรวจสอบ
              </p>
            )}
            {user ? (
              <button
                onClick={() => setOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 text-base font-semibold text-white shadow-lg shadow-red-600/30 active:bg-red-700"
              >
                <Megaphone size={20} /> แจ้งเหตุ
              </button>
            ) : (
              <>
                <Link
                  href="/login?next=%2F%3Freport%3D1"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-3.5 text-base font-semibold text-white shadow-lg shadow-red-600/30 active:bg-red-700"
                >
                  <Megaphone size={20} /> แจ้งเหตุ
                </Link>
                <p className="mt-1.5 text-center text-xs text-slate-500">
                  ดูข้อมูลได้โดยไม่ต้องเข้าสู่ระบบ · เข้าสู่ระบบด้วย LINE เมื่อต้องการแจ้งเหตุ
                </p>
              </>
            )}
          </div>
        </div>

        {detail && <IncidentDetailModal incident={detail} onClose={() => setDetail(null)} />}

        {open && (
          <div className="fixed inset-0 z-[1200] fade-in flex items-end justify-center bg-slate-900/60">
            <div className="sheet-in max-h-full w-full max-w-xl space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5">
              <div className="flex items-center justify-between">
                <p className="text-lg font-bold text-slate-900">แจ้งเหตุ</p>
                <button
                  onClick={() => setOpen(false)}
                  aria-label="ปิด"
                  className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(TYPE_LABEL) as IncidentType[]).map((t) => {
                  const Icon = TYPE_ICON[t];
                  return (
                    <button
                      key={t}
                      onClick={() => setType(t)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-sm font-medium ${
                        type === t
                          ? 'border-navy-900 bg-navy-900 text-white'
                          : 'border-slate-200 text-slate-700'
                      }`}
                    >
                      <Icon size={22} />
                      {TYPE_LABEL[t]}
                    </button>
                  );
                })}
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">ตำแหน่งที่เกิดเหตุ</p>
                <button
                  onClick={locate}
                  disabled={locating}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-700"
                >
                  <LocateFixed size={16} />
                  {locating ? 'กำลังหาตำแหน่ง...' : pos ? 'ใช้ตำแหน่งของฉันแล้ว ✓' : 'ใช้ตำแหน่งปัจจุบันของฉัน'}
                </button>
                {!pos && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <select
                      value={reportDistrict}
                      onChange={(e) => {
                        setReportDistrict(e.target.value);
                        setSub(tambonsOf(e.target.value)[0]);
                      }}
                      className="rounded-xl border border-slate-300 bg-white p-3 text-sm"
                    >
                      {Object.keys(TAMBONS).map((d) => (
                        <option key={d} value={d}>
                          หรือเลือก อ.{d}
                        </option>
                      ))}
                    </select>
                    <select
                      value={sub}
                      onChange={(e) => setSub(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white p-3 text-sm"
                    >
                      {tambonsOf(reportDistrict).map((s) => (
                        <option key={s} value={s}>
                          ต.{s}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="เล่าสิ่งที่เห็น เช่น ควันขึ้นที่ไหน น้ำสูงแค่ไหน"
                rows={3}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />

              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-3 text-sm text-slate-600"
              >
                <Camera size={16} /> {photo ? `แนบรูปแล้ว: ${photo.name}` : 'แนบรูปถ่าย (ไม่บังคับ)'}
              </button>

              {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
              <button
                onClick={submit}
                disabled={busy}
                className="w-full rounded-xl bg-red-600 py-3.5 font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'กำลังส่ง...' : 'ส่งเรื่อง'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function shortSource(source: string) {
  if (source.includes('ThaiWater')) return 'ThaiWater';
  if (source.includes('FIRMS') || source.includes('ดาวเทียม')) return 'ดาวเทียม';
  if (source.includes('ประชาชน')) return 'ประชาชนแจ้ง';
  return source;
}

function IncidentRow({ i, onOpen }: { i: Incident; onOpen: (i: Incident) => void }) {
  const Icon = TYPE_ICON[i.type];
  return (
    <li
      onClick={() => onOpen(i)}
      className="flex cursor-pointer items-center gap-3 rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
        <Icon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{i.title}</p>
        <p className="truncate text-xs text-slate-500">
          ต.{i.subdistrict} · {formatSmartDateTime(i.reportedAt)} · {shortSource(i.source)}
        </p>
      </div>
      <StatusBadge status={i.status} />
    </li>
  );
}

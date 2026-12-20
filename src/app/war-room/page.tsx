'use client';

import { useState } from 'react';
import { CheckCircle2, Clock, Database, Droplets, ListChecks, Siren } from 'lucide-react';
import IncidentMap from '@/components/IncidentMap';
import { RISK_STYLE, RiskBadge, StatusBadge, TYPE_LABEL } from '@/components/StatusBadge';
import { apiFetch, usePolling } from '@/lib/client/api';
import { formatDateTime, formatTime } from '@/lib/format';
import { DISTRICT_NAMES, tambonsOf } from '@/lib/geo';
import type { EnvironmentSnapshot, Incident, RiskLevel } from '@/types/incident';

const SOURCE_LABEL: Record<string, string> = {
  air4thai: 'คุณภาพอากาศ (กรมควบคุมมลพิษ)',
  thaiwater: 'ระดับน้ำ (สสน.)',
  firms: 'จุดความร้อน (NASA FIRMS)',
};

export default function WarRoomPage() {
  const { data } = usePolling<{ incidents: Incident[] }>('/api/incidents', 8000);
  const { data: env, reload: reloadEnv } = usePolling<EnvironmentSnapshot>('/api/environment', 60000);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [district, setDistrict] = useState(DISTRICT_NAMES[0]);

  const incidents = data?.incidents ?? [];
  const total = incidents.length;
  const resolved = incidents.filter((i) => i.status === 'resolved').length;
  const pending = incidents.filter((i) => i.status === 'pending').length;
  const accepted = incidents.filter((i) => i.status === 'accepted').length;
  const rate = total ? Math.round((resolved / total) * 100) : 0;

  const setWater = async (district: string, subdistrict: string, level: RiskLevel, note: string) => {
    setSaving(`${district}/${subdistrict}`);
    try {
      await apiFetch('/api/water-status', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ district, subdistrict, level, note }),
      });
      await reloadEnv();
    } finally {
      setSaving(null);
    }
  };

  const kpis = [
    { label: 'เหตุทั้งหมด', value: total, icon: ListChecks, tone: 'text-slate-900' },
    { label: 'รอรับงาน', value: pending, icon: Siren, tone: 'text-red-600' },
    { label: 'กำลังดำเนินการ', value: accepted, icon: Clock, tone: 'text-amber-600' },
    { label: 'ปิดแล้ว', value: `${resolved} (${rate}%)`, icon: CheckCircle2, tone: 'text-emerald-600' },
  ];

  return (
    <div className="stagger mx-auto w-full max-w-[1600px] flex-1 space-y-4 p-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <p className="flex items-center gap-1.5 text-sm text-slate-500"><Icon size={16} /> {label}</p>
            <p className={`mt-1 text-3xl font-bold ${tone}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="h-[420px] overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 lg:col-span-3 lg:h-[560px]">
          <IncidentMap incidents={incidents} fit selectedId={selected?.id} onSelect={setSelected} />
        </div>

        <aside className="space-y-4 lg:col-span-2">
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <p className="flex items-center gap-2 font-semibold text-slate-900"><Droplets size={18} /> สถานะน้ำดื่ม-น้ำใช้รายตำบล</p>
            <p className="text-xs text-slate-500">ผู้บริหารกำหนดจากผลตรวจคุณภาพน้ำ ประชาชนจะเห็นทันที</p>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
            >
              {DISTRICT_NAMES.map((d) => <option key={d} value={d}>อ.{d}</option>)}
            </select>
            <div className="mt-3 max-h-96 space-y-3 overflow-y-auto pr-1">
              {tambonsOf(district).map((s) => {
                const cur = env?.waterStatus.find((w) => w.district === district && w.subdistrict === s);
                return (
                  <WaterRow
                    key={`${district}/${s}`}
                    district={district}
                    sub={s}
                    level={cur?.level ?? null}
                    note={cur?.note ?? ''}
                    busy={saving === `${district}/${s}`}
                    onSave={setWater}
                  />
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <p className="flex items-center gap-2 font-semibold text-slate-900"><Database size={18} /> สถานะแหล่งข้อมูล</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {env?.sources.map((s) => (
                <li key={s.source} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${s.ok ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    {SOURCE_LABEL[s.source] ?? s.source}
                  </span>
                  <span className="text-xs text-slate-500">{s.ok ? formatTime(s.lastRunAt) : (s.message ?? 'ล้มเหลว')}</span>
                </li>
              ))}
              {env && env.sources.length === 0 && <li className="text-xs text-slate-500">ยังไม่มีข้อมูล</li>}
            </ul>
          </section>
        </aside>
      </div>

      <section className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <p className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-900">รายการเหตุการณ์ทั้งหมด</p>
        <ul className="divide-y divide-slate-100 md:hidden">
          {incidents.map((i) => (
            <li
              key={i.id}
              onClick={() => setSelected(i)}
              className={`cursor-pointer space-y-2 p-4 ${selected?.id === i.id ? 'bg-sky-50' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{i.title}</p>
                  <p className="text-xs text-slate-500">
                    {i.code} · {TYPE_LABEL[i.type]} · อ.{i.district} ต.{i.subdistrict}
                  </p>
                </div>
                <RiskBadge level={i.riskLevel} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={i.status} />
                <span className="text-xs text-slate-500">
                  {i.assignedTo || 'ยังไม่มีผู้รับงาน'} · {formatDateTime(i.reportedAt)}
                </span>
              </div>
            </li>
          ))}
          {incidents.length === 0 && (
            <li className="p-8 text-center text-sm text-slate-500">ยังไม่มีเหตุการณ์</li>
          )}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2">รหัส</th>
                <th className="px-4 py-2">เหตุการณ์</th>
                <th className="hidden px-4 py-2 sm:table-cell">อำเภอ / ตำบล</th>
                <th className="px-4 py-2">ความเสี่ยง</th>
                <th className="px-4 py-2">สถานะ</th>
                <th className="hidden px-4 py-2 md:table-cell">ผู้รับผิดชอบ</th>
                <th className="hidden px-4 py-2 md:table-cell">เวลา</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {incidents.map((i) => (
                <tr
                  key={i.id}
                  onClick={() => setSelected(i)}
                  className={`cursor-pointer hover:bg-slate-50 ${selected?.id === i.id ? 'bg-sky-50' : ''}`}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{i.code}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-medium text-slate-900">{i.title}</span>
                    <span className="block text-xs text-slate-500">{TYPE_LABEL[i.type]}</span>
                  </td>
                  <td className="hidden px-4 py-2.5 sm:table-cell">อ.{i.district} ต.{i.subdistrict}</td>
                  <td className="px-4 py-2.5"><RiskBadge level={i.riskLevel} /></td>
                  <td className="px-4 py-2.5"><StatusBadge status={i.status} /></td>
                  <td className="hidden px-4 py-2.5 md:table-cell">{i.assignedTo || '–'}</td>
                  <td className="hidden whitespace-nowrap px-4 py-2.5 text-xs text-slate-500 md:table-cell">{formatDateTime(i.reportedAt)}</td>
                </tr>
              ))}
              {incidents.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-slate-500">ยังไม่มีเหตุการณ์</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {selected?.evidenceImage && (
          <div className="border-t border-slate-100 p-4">
            <p className="mb-2 text-sm font-medium">หลักฐาน {selected.code}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={selected.evidenceImage} alt="หลักฐาน" className="max-h-72 rounded-xl" />
          </div>
        )}
      </section>
    </div>
  );
}

function WaterRow({
  district, sub, level, note, busy, onSave,
}: {
  district: string;
  sub: string;
  level: RiskLevel | null;
  note: string;
  busy: boolean;
  onSave: (d: string, s: string, l: RiskLevel, n: string) => void;
}) {
  const [text, setText] = useState(note);
  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-20 shrink-0 text-sm font-medium">ต.{sub}</span>
        <div className="flex flex-1 gap-1">
          {(['low', 'medium', 'high'] as RiskLevel[]).map((l) => (
            <button
              key={l}
              disabled={busy}
              onClick={() => onSave(district, sub, l, text)}
              className={`flex-1 rounded-lg py-1.5 text-xs font-medium ring-1 ring-inset ${
                level === l ? RISK_STYLE[l].chip : 'text-slate-500 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {RISK_STYLE[l].label}
            </button>
          ))}
        </div>
      </div>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => level && text !== note && onSave(district, sub, level, text)}
        placeholder="หมายเหตุ เช่น พบสารหนูเกินเกณฑ์ งดใช้ดื่ม"
        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-xs"
      />
    </div>
  );
}

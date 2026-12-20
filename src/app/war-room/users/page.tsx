'use client';

import { useState } from 'react';
import { MapPin, Plus, X } from 'lucide-react';
import { apiFetch, usePolling } from '@/lib/client/api';
import { formatDateTime } from '@/lib/format';
import { DISTRICT_NAMES, tambonsOf } from '@/lib/geo';
import type { Area, ManagedUser, Role } from '@/types/incident';

const ROLES: { id: Role; label: string }[] = [
  { id: 'citizen', label: 'ประชาชน' },
  { id: 'officer', label: 'เจ้าหน้าที่' },
  { id: 'admin', label: 'ผู้บริหาร' },
];

const areaKey = (a: Area) => `${a.district}/${a.subdistrict ?? ''}`;
const areaLabel = (a: Area) => (a.subdistrict ? `ต.${a.subdistrict} อ.${a.district}` : `ทั้ง อ.${a.district}`);

export default function UsersPage() {
  const { data, reload } = usePolling<{ users: ManagedUser[] }>('/api/users', 30000);
  const [error, setError] = useState<string | null>(null);

  const update = async (u: ManagedUser, role: Role, areas: Area[]) => {
    setError(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, areas }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
    }
    await reload();
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 p-4">
      <div className="rise">
        <h1 className="text-xl font-bold text-slate-900">ผู้ใช้และสิทธิ์</h1>
        <p className="text-sm text-slate-500">
          ผู้ที่เข้าสู่ระบบครั้งแรกจะเป็น “ประชาชน” กำหนดเป็นเจ้าหน้าที่ได้ที่นี่ และเพิ่มพื้นที่รับผิดชอบได้หลายอำเภอหลายตำบล
        </p>
      </div>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <ul className="stagger mt-4 space-y-3">
        {data?.users.map((u) => (
          <UserCard key={u.id} u={u} onChange={(role, areas) => update(u, role, areas)} />
        ))}
      </ul>
    </div>
  );
}

function UserCard({ u, onChange }: { u: ManagedUser; onChange: (role: Role, areas: Area[]) => void }) {
  const [district, setDistrict] = useState(DISTRICT_NAMES[0]);
  const [tambon, setTambon] = useState('');

  const add = () => {
    const next: Area = { district, subdistrict: tambon || undefined };
    if (u.areas.some((a) => areaKey(a) === areaKey(next))) return;
    onChange('officer', [...u.areas, next]);
    setTambon('');
  };

  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center gap-3">
        {u.pictureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={u.pictureUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
        ) : (
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-600">
            {u.displayName.slice(0, 1)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{u.displayName}</p>
          <p className="text-xs text-slate-500">เข้าใช้ล่าสุด {formatDateTime(u.lastLoginAt)}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {ROLES.map((r) => (
          <button
            key={r.id}
            onClick={() => u.role !== r.id && onChange(r.id, r.id === 'officer' ? [{ district: DISTRICT_NAMES[0] }] : [])}
            className={`rounded-lg py-2 text-sm font-medium ${
              u.role === r.id ? 'bg-[#0b1f3a] text-white shadow-sm' : 'text-slate-600 hover:bg-white'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {u.role === 'officer' && (
        <div className="mt-3">
          <p className="mb-2 flex items-center gap-1 text-xs font-medium text-slate-500">
            <MapPin size={13} /> พื้นที่รับผิดชอบ ({u.areas.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {u.areas.map((a) => (
              <span
                key={areaKey(a)}
                className="inline-flex items-center gap-1 rounded-full bg-sky-50 py-1 pl-3 pr-1.5 text-sm text-sky-900 ring-1 ring-sky-200"
              >
                {areaLabel(a)}
                <button
                  aria-label="ลบพื้นที่"
                  disabled={u.areas.length <= 1}
                  onClick={() => onChange('officer', u.areas.filter((x) => areaKey(x) !== areaKey(a)))}
                  className="rounded-full p-1 hover:bg-sky-200 disabled:opacity-30"
                >
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setTambon('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            >
              {DISTRICT_NAMES.map((d) => <option key={d} value={d}>อ.{d}</option>)}
            </select>
            <select
              value={tambon}
              onChange={(e) => setTambon(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
            >
              <option value="">ทั้งอำเภอ</option>
              {tambonsOf(district).map((s) => <option key={s} value={s}>ต.{s}</option>)}
            </select>
            <button
              onClick={add}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0b1f3a] px-3 py-2 text-sm font-medium text-white"
            >
              <Plus size={15} /> เพิ่ม
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

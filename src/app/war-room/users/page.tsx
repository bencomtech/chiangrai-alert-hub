'use client';

import { useState } from 'react';
import { apiFetch, usePolling } from '@/lib/client/api';
import { formatDateTime } from '@/lib/format';
import { DISTRICT_NAMES, tambonsOf } from '@/lib/geo';
import type { ManagedUser, Role } from '@/types/incident';

const ROLES: { id: Role; label: string }[] = [
  { id: 'citizen', label: 'ประชาชน' },
  { id: 'officer', label: 'เจ้าหน้าที่' },
  { id: 'admin', label: 'ผู้บริหาร' },
];

export default function UsersPage() {
  const { data, reload } = usePolling<{ users: ManagedUser[] }>('/api/users', 30000);
  const [error, setError] = useState<string | null>(null);

  const update = async (u: ManagedUser, role: Role, district: string | null, subdistrict: string | null) => {
    setError(null);
    try {
      await apiFetch(`/api/users/${u.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, district, subdistrict }),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ');
    }
    await reload();
  };

  return (
    <div className="rise mx-auto w-full max-w-4xl flex-1 p-4">
      <h1 className="text-xl font-bold text-slate-900">ผู้ใช้และสิทธิ์</h1>
      <p className="text-sm text-slate-500">
        ผู้ที่เข้าสู่ระบบครั้งแรกจะเป็น “ประชาชน” กำหนดเป็นเจ้าหน้าที่พร้อมอำเภอที่รับผิดชอบ (ระบุตำบลหรือไม่ก็ได้) ได้ที่นี่
      </p>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="mt-4 overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2">ผู้ใช้</th>
              <th className="px-4 py-2">บทบาท</th>
              <th className="px-4 py-2">พื้นที่รับผิดชอบ</th>
              <th className="hidden px-4 py-2 sm:table-cell">เข้าใช้ล่าสุด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data?.users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-2.5 font-medium">{u.displayName}</td>
                <td className="px-4 py-2.5">
                  <select
                    value={u.role}
                    onChange={(e) => {
                      const role = e.target.value as Role;
                      update(u, role, role === 'officer' ? (u.district ?? DISTRICT_NAMES[0]) : null, null);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1"
                  >
                    {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </td>
                <td className="px-4 py-2.5">
                  {u.role === 'officer' ? (
                    <span className="flex flex-wrap gap-2">
                      <select
                        value={u.district ?? ''}
                        onChange={(e) => update(u, 'officer', e.target.value, null)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1"
                      >
                        {!u.district && <option value="">เลือกอำเภอ</option>}
                        {DISTRICT_NAMES.map((d) => <option key={d} value={d}>อ.{d}</option>)}
                      </select>
                      <select
                        value={u.subdistrict ?? ''}
                        onChange={(e) => update(u, 'officer', u.district ?? null, e.target.value || null)}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1"
                      >
                        <option value="">ทั้งอำเภอ</option>
                        {tambonsOf(u.district ?? '').map((s) => <option key={s} value={s}>ต.{s}</option>)}
                      </select>
                    </span>
                  ) : '–'}
                </td>
                <td className="hidden px-4 py-2.5 text-xs text-slate-500 sm:table-cell">{formatDateTime(u.lastLoginAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

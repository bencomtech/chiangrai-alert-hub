'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/client/api';

export default function DevLogin({ next }: { next: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const login = async (role: string) => {
    try {
      const { redirect } = await apiFetch<{ redirect: string }>('/api/auth/dev', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, next }),
      });
      router.push(redirect);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ผิดพลาด');
    }
  };

  return (
    <div className="mt-6 border-t border-dashed border-slate-300 pt-4">
      <p className="text-xs font-semibold text-amber-700">สำหรับนักพัฒนา (แสดงเฉพาะตอนยังไม่ตั้งค่า LINE)</p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {[
          ['citizen', 'ประชาชน'],
          ['officer', 'เจ้าหน้าที่'],
          ['admin', 'ผู้บริหาร'],
        ].map(([role, label]) => (
          <button
            key={role}
            onClick={() => login(role)}
            className="rounded-lg border border-slate-300 py-2 text-sm hover:bg-slate-50"
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}

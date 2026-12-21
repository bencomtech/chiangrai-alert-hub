'use client';

import { useEffect } from 'react';
import { ExternalLink, MapPin, Radio, User, X } from 'lucide-react';
import { RiskBadge, StatusBadge, TYPE_ICON, TYPE_LABEL } from '@/components/StatusBadge';
import { formatDateTime } from '@/lib/format';
import type { Incident } from '@/types/incident';

function Step({ label, at, done }: { label: string; at?: string; done: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${done ? 'bg-emerald-500' : 'bg-slate-300'}`} />
      <span className={`flex-1 text-sm ${done ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
      <span className="text-xs text-slate-500">{at ? formatDateTime(at) : '–'}</span>
    </li>
  );
}

export default function IncidentDetailModal({ incident: i, onClose }: { incident: Incident; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const Icon = TYPE_ICON[i.type];
  const [lat, lng] = i.coordinates;
  const hasOwner = i.status !== 'pending' && i.assignedTo;

  return (
    <div className="fade-in fixed inset-0 z-[1000] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="sheet-in max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0b1f3a] text-white">
            <Icon size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">{i.code} · {TYPE_LABEL[i.type]}</p>
            <h2 className="text-lg font-bold leading-snug text-slate-900">{i.title}</h2>
          </div>
          <button onClick={onClose} aria-label="ปิด" className="rounded-full p-2 text-slate-500 hover:bg-slate-100">
            <X size={20} />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge status={i.status} />
          <RiskBadge level={i.riskLevel} />
        </div>

        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex items-start gap-2">
            <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
            <dd className="text-slate-800">ต.{i.subdistrict} อ.{i.district} จ.เชียงราย</dd>
          </div>
          {i.source && (
            <div className="flex items-start gap-2">
              <Radio size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <dd className="text-slate-800">แหล่งที่มา: {i.source}</dd>
            </div>
          )}
          {hasOwner && (
            <div className="flex items-start gap-2">
              <User size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <dd className="text-slate-800">ผู้รับผิดชอบ: {i.assignedTo}</dd>
            </div>
          )}
        </dl>

        {i.description && (
          <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{i.description}</p>
        )}

        <ul className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3">
          <Step label="แจ้งเหตุ" at={i.reportedAt} done />
          <Step label="เจ้าหน้าที่รับงาน" at={i.acceptedAt} done={!!i.acceptedAt} />
          <Step label="ปิดงาน" at={i.resolvedAt} done={!!i.resolvedAt} />
        </ul>

        {[
          { label: 'รูปตอนแจ้งเหตุ', src: i.evidenceImage },
          { label: 'รูปตอนปิดงาน', src: i.resolutionImage },
        ].map(
          (p) =>
            p.src && (
              <div key={p.label} className="mt-4">
                <p className="mb-1.5 text-sm font-medium text-slate-800">{p.label}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={p.label} className="max-h-80 w-full rounded-xl object-cover" />
              </div>
            ),
        )}

        <a
          href={`https://www.google.com/maps?q=${lat},${lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-700"
        >
          <ExternalLink size={15} /> เปิดในแผนที่
        </a>
      </div>
    </div>
  );
}

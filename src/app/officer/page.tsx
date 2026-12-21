'use client';

import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Clock, Hand, MapPin, X } from 'lucide-react';
import IncidentDetailModal from '@/components/IncidentDetailModal';
import { RiskBadge, StatusBadge, TYPE_ICON, TYPE_LABEL } from '@/components/StatusBadge';
import { apiFetch, currentPosition, shrinkImage, usePolling } from '@/lib/client/api';
import { formatDateTime, formatSmartDateTime } from '@/lib/format';
import type { Incident } from '@/types/incident';

type Filter = 'pending' | 'mine' | 'resolved';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'รอรับ' },
  { id: 'mine', label: 'ของฉัน' },
  { id: 'resolved', label: 'ปิดแล้ว' },
];

export default function OfficerPage() {
  const { data, reload } = usePolling<{ incidents: Incident[] }>('/api/incidents', 8000);
  const [filter, setFilter] = useState<Filter>('pending');
  const [closing, setClosing] = useState<Incident | null>(null);
  const [detail, setDetail] = useState<Incident | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const all = data?.incidents ?? [];
  const lists: Record<Filter, Incident[]> = {
    pending: all.filter((i) => i.status === 'pending'),
    mine: all.filter((i) => i.status === 'accepted' && i.mine),
    resolved: all.filter((i) => i.status === 'resolved'),
  };
  const shown = lists[filter];

  const accept = async (i: Incident) => {
    setBusy(i.id);
    setError(null);
    try {
      await apiFetch(`/api/incidents/${i.id}/accept`, { method: 'POST' });
      setFilter('mine');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'รับงานไม่สำเร็จ');
    } finally {
      await reload();
      setBusy(null);
    }
  };

  const resolve = async () => {
    if (!closing || !photo) return;
    setBusy(closing.id);
    setError(null);
    try {
      const pos = await currentPosition();
      const form = new FormData();
      form.set('photo', await shrinkImage(photo));
      form.set('note', note);
      if (pos) {
        form.set('lat', String(pos[0]));
        form.set('lng', String(pos[1]));
      }
      await apiFetch(`/api/incidents/${closing.id}/resolve`, { method: 'POST', body: form });
      setClosing(null);
      setPhoto(null);
      setNote('');
      setFilter('resolved');
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ปิดงานไม่สำเร็จ');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl flex-1 px-4 py-5">
      <h1 className="text-xl font-bold text-slate-900">งานของฉัน</h1>
      <p className="text-sm text-slate-500">งานในพื้นที่รับผิดชอบ อัปเดตอัตโนมัติ</p>

      <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-lg py-2 text-sm font-medium ${
              filter === f.id ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {f.label} <span className="text-xs text-slate-400">{lists[f.id].length}</span>
          </button>
        ))}
      </div>

      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <ul className="mt-4 space-y-3">
        {shown.length === 0 && (
          <li className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500 ring-1 ring-slate-200">
            ไม่มีงานในหมวดนี้
          </li>
        )}
        {shown.map((i) => {
          const Icon = TYPE_ICON[i.type];
          return (
            <li key={i.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
              <div className="flex cursor-pointer items-start gap-3" onClick={() => setDetail(i)}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-white">
                  <Icon size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{i.title}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                    <span>{i.code}</span>
                    <span>{TYPE_LABEL[i.type]}</span>
                    <span className="flex items-center gap-1"><MapPin size={12} /> ต.{i.subdistrict}</span>
                    <span className="flex items-center gap-1"><Clock size={12} /> {formatSmartDateTime(i.reportedAt)}</span>
                  </p>
                </div>
                <RiskBadge level={i.riskLevel} />
              </div>
              {i.description && <p className="mt-3 text-sm text-slate-700">{i.description}</p>}
              <p className="mt-2 text-xs text-slate-400">แหล่งที่มา: {i.source}</p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <StatusBadge status={i.status} />
                {i.status === 'pending' && (
                  <button
                    onClick={() => accept(i)}
                    disabled={busy === i.id}
                    className="flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    <Hand size={16} /> {busy === i.id ? 'กำลังรับ...' : 'รับงาน'}
                  </button>
                )}
                {i.status === 'accepted' && i.mine && (
                  <button
                    onClick={() => {
                      setClosing(i);
                      setError(null);
                    }}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    <CheckCircle2 size={16} /> ปิดงาน
                  </button>
                )}
                {i.status === 'accepted' && !i.mine && (
                  <span className="text-xs text-slate-500">{i.assignedTo} กำลังดำเนินการ</span>
                )}
                {i.status === 'resolved' && i.resolvedAt && (
                  <span className="text-xs text-slate-500">ปิดเมื่อ {formatDateTime(i.resolvedAt)}</span>
                )}
              </div>
              {i.status === 'resolved' && i.resolutionImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.resolutionImage} alt="หลักฐานการปิดงาน" className="mt-3 max-h-56 w-full rounded-xl object-cover" />
              )}
            </li>
          );
        })}
      </ul>

      {closing && (
        <div className="fixed inset-0 z-[1200] flex items-end bg-slate-900/60 sm:items-center sm:justify-center">
          <div className="w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <p className="text-lg font-bold">ปิดงาน {closing.code}</p>
              <button onClick={() => setClosing(null)} aria-label="ปิด" className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>
            <p className="text-sm text-slate-600">ถ่ายรูปหน้างานเป็นหลักฐาน (จำเป็น) ระบบจะบันทึกเวลาและตำแหน่งของคุณ</p>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            <button
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-5 text-sm font-medium text-slate-700"
            >
              <Camera size={18} /> {photo ? `ถ่ายแล้ว: ${photo.name}` : 'ถ่ายรูปหลักฐาน'}
            </button>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="หมายเหตุ (ไม่บังคับ)"
              rows={2}
              className="w-full rounded-xl border border-slate-300 p-3 text-sm"
            />
            {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
            <button
              onClick={resolve}
              disabled={!photo || busy !== null}
              className="w-full rounded-xl bg-emerald-600 py-3.5 font-semibold text-white disabled:opacity-40"
            >
              {busy ? 'กำลังบันทึก...' : 'ยืนยันปิดงาน'}
            </button>
          </div>
        </div>
      )}
      {detail && <IncidentDetailModal incident={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

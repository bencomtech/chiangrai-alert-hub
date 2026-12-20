import { Droplets, Flame, Waves, type LucideIcon } from 'lucide-react';
import type { IncidentStatus, IncidentType, RiskLevel } from '@/types/incident';

export const RISK_STYLE: Record<
  RiskLevel,
  { label: string; chip: string; dot: string; color: string }
> = {
  low: {
    label: 'ปลอดภัย',
    chip: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    dot: 'bg-emerald-500',
    color: '#16a34a',
  },
  medium: {
    label: 'เฝ้าระวัง',
    chip: 'bg-amber-50 text-amber-800 ring-amber-600/25',
    dot: 'bg-amber-500',
    color: '#d97706',
  },
  high: {
    label: 'อันตราย',
    chip: 'bg-red-50 text-red-700 ring-red-600/20',
    dot: 'bg-red-500',
    color: '#dc2626',
  },
};

export const STATUS_LABEL: Record<IncidentStatus, string> = {
  pending: 'รอรับงาน',
  accepted: 'กำลังดำเนินการ',
  resolved: 'ปิดงานแล้ว',
};

const STATUS_STYLE: Record<IncidentStatus, { chip: string; dot: string }> = {
  pending: { chip: 'bg-slate-100 text-slate-700 ring-slate-500/20', dot: 'bg-slate-400' },
  accepted: { chip: 'bg-blue-50 text-blue-700 ring-blue-600/20', dot: 'bg-blue-500' },
  resolved: { chip: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
};

export const TYPE_LABEL: Record<IncidentType, string> = {
  hotspot: 'ไฟ/ควัน',
  water_quality: 'คุณภาพน้ำ',
  flood: 'น้ำหลาก',
};

export const TYPE_ICON: Record<IncidentType, LucideIcon> = {
  hotspot: Flame,
  water_quality: Droplets,
  flood: Waves,
};

const base =
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset';

export function RiskBadge({ level }: { level: RiskLevel }) {
  const s = RISK_STYLE[level];
  return (
    <span className={`${base} ${s.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`${base} ${s.chip}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

import { NextRequest, NextResponse } from 'next/server';
import { isTambon } from '@/lib/geo';
import { db } from '@/lib/server/db';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import type { RiskLevel } from '@/types/incident';

export const PUT = handle(async (req: NextRequest) => {
  const admin = await apiUser(['admin']);
  const body = (await req.json()) as { district: string; subdistrict: string; level: RiskLevel; note?: string };
  if (!isTambon(body.district, body.subdistrict)) throw new HttpError(400, 'ตำบลไม่ถูกต้อง');
  if (!['low', 'medium', 'high'].includes(body.level)) throw new HttpError(400, 'ระดับไม่ถูกต้อง');
  await db.query(
    `INSERT INTO water_status (district, subdistrict, level, note, updated_by) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (district, subdistrict) DO UPDATE SET level=$3, note=$4, updated_by=$5, updated_at=now()`,
    [body.district, body.subdistrict, body.level, (body.note ?? '').slice(0, 300), admin.id],
  );
  return NextResponse.json({ ok: true });
});

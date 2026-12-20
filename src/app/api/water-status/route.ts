import { NextRequest, NextResponse } from 'next/server';
import { SUBDISTRICTS } from '@/lib/geo';
import { db } from '@/lib/server/db';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import type { RiskLevel } from '@/types/incident';

export const PUT = handle(async (req: NextRequest) => {
  const admin = await apiUser(['admin']);
  const body = (await req.json()) as { subdistrict: string; level: RiskLevel; note?: string };
  if (!(body.subdistrict in SUBDISTRICTS)) throw new HttpError(400, 'ตำบลไม่ถูกต้อง');
  if (!['low', 'medium', 'high'].includes(body.level)) throw new HttpError(400, 'ระดับไม่ถูกต้อง');
  await db.query(
    `INSERT INTO water_status (subdistrict, level, note, updated_by) VALUES ($1,$2,$3,$4)
     ON CONFLICT (subdistrict) DO UPDATE SET level=$2, note=$3, updated_by=$4, updated_at=now()`,
    [body.subdistrict, body.level, (body.note ?? '').slice(0, 300), admin.id],
  );
  return NextResponse.json({ ok: true });
});

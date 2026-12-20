import { NextRequest, NextResponse } from 'next/server';
import { DISTRICT_NAMES, isTambon } from '@/lib/geo';
import { db } from '@/lib/server/db';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import type { Area, Role } from '@/types/incident';

export const PATCH = handle(
  async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const admin = await apiUser(['admin']);
    const { id } = await ctx.params;
    const body = (await req.json()) as { role: Role; areas?: Area[] };
    if (!['citizen', 'officer', 'admin'].includes(body.role)) throw new HttpError(400, 'บทบาทไม่ถูกต้อง');
    if (id === admin.id && body.role !== 'admin') throw new HttpError(400, 'ไม่สามารถลดสิทธิ์ตัวเองได้');
    const areas = body.role === 'officer' ? (body.areas ?? []).slice(0, 60) : [];
    if (body.role === 'officer' && !areas.length) throw new HttpError(400, 'เจ้าหน้าที่ต้องระบุอย่างน้อย 1 พื้นที่');
    for (const a of areas) {
      if (!a.subdistrict ? !DISTRICT_NAMES.includes(a.district) : !isTambon(a.district, a.subdistrict)) {
        throw new HttpError(400, 'พื้นที่ไม่ถูกต้อง');
      }
    }
    const res = await db.query('UPDATE users SET role = $2 WHERE id = $1', [id, body.role]);
    if (!res.rowCount) throw new HttpError(404, 'ไม่พบผู้ใช้');
    await db.query('DELETE FROM user_areas WHERE user_id = $1', [id]);
    for (const a of areas) {
      await db.query('INSERT INTO user_areas (user_id, district, subdistrict) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
        id,
        a.district,
        a.subdistrict ?? '',
      ]);
    }
    return NextResponse.json({ ok: true });
  },
);

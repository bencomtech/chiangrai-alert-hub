import { NextRequest, NextResponse } from 'next/server';
import { SUBDISTRICTS } from '@/lib/geo';
import { db } from '@/lib/server/db';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import type { Role } from '@/types/incident';

export const PATCH = handle(
  async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const admin = await apiUser(['admin']);
    const { id } = await ctx.params;
    const body = (await req.json()) as { role: Role; subdistrict?: string | null };
    if (!['citizen', 'officer', 'admin'].includes(body.role)) throw new HttpError(400, 'บทบาทไม่ถูกต้อง');
    if (id === admin.id && body.role !== 'admin') throw new HttpError(400, 'ไม่สามารถลดสิทธิ์ตัวเองได้');
    const sub = body.role === 'officer' ? (body.subdistrict ?? null) : null;
    if (sub && !(sub in SUBDISTRICTS)) throw new HttpError(400, 'ตำบลไม่ถูกต้อง');
    if (body.role === 'officer' && !sub) throw new HttpError(400, 'เจ้าหน้าที่ต้องระบุตำบลที่รับผิดชอบ');
    const res = await db.query('UPDATE users SET role = $2, subdistrict = $3 WHERE id = $1', [id, body.role, sub]);
    if (!res.rowCount) throw new HttpError(404, 'ไม่พบผู้ใช้');
    return NextResponse.json({ ok: true });
  },
);

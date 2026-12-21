import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/server/db';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import { readImage } from '@/lib/server/incidents';

export const GET = handle(
  async (_req: NextRequest, ctx: { params: Promise<{ name: string }> }) => {
    const user = await apiUser();
    const { name } = await ctx.params;
    if (user.role === 'citizen') {
      const own = await db.query(
        `SELECT 1 FROM incidents WHERE reported_by = $1 AND (evidence_file = $2 OR resolution_file = $2) LIMIT 1`,
        [user.id, name],
      );
      if (!own.rows[0]) throw new HttpError(403, 'ไม่มีสิทธิ์เข้าถึง');
    }
    const { data, type } = await readImage(name);
    return new NextResponse(new Uint8Array(data), {
      headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' },
    });
  },
);

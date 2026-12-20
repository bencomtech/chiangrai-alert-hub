import { NextRequest, NextResponse } from 'next/server';
import { apiUser, handle } from '@/lib/server/guard';
import { readImage } from '@/lib/server/incidents';

export const GET = handle(
  async (_req: NextRequest, ctx: { params: Promise<{ name: string }> }) => {
    await apiUser(['officer', 'admin']);
    const { data, type } = await readImage((await ctx.params).name);
    return new NextResponse(new Uint8Array(data), {
      headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' },
    });
  },
);

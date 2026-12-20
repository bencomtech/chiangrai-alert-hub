import { NextRequest, NextResponse } from 'next/server';
import { apiUser, handle } from '@/lib/server/guard';
import { acceptIncident } from '@/lib/server/incidents';

export const POST = handle(
  async (_req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const user = await apiUser(['officer', 'admin']);
    await acceptIncident(user, (await ctx.params).id);
    return NextResponse.json({ ok: true });
  },
);

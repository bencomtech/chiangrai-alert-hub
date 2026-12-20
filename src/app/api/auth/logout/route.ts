import { NextResponse } from 'next/server';
import { assertSameOrigin, handle } from '@/lib/server/guard';
import { endSession } from '@/lib/server/session';

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await endSession();
  return NextResponse.json({ ok: true });
});

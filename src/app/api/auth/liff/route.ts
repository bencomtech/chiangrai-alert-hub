import { NextRequest, NextResponse } from 'next/server';
import { HttpError, handle } from '@/lib/server/guard';
import { rateLimit } from '@/lib/server/ratelimit';
import { homeFor, safeNext, startSession } from '@/lib/server/session';
import { upsertLineUser } from '@/lib/server/users';

// Signs a user in from a LIFF ID token. LINE verifies the token and that it was issued for our channel.
export const POST = handle(async (req: NextRequest) => {
  rateLimit(req, 'liff-login', 30, 10 * 60_000);
  const { idToken, next } = (await req.json()) as { idToken?: string; next?: string };
  if (!idToken || !process.env.LINE_CHANNEL_ID) throw new HttpError(400, 'ข้อมูลเข้าสู่ระบบไม่ครบ');
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: process.env.LINE_CHANNEL_ID }),
  });
  if (!res.ok) throw new HttpError(401, 'LINE ปฏิเสธการเข้าสู่ระบบ');
  const p = (await res.json()) as { sub: string; name?: string; picture?: string };
  const user = await upsertLineUser({ lineUserId: p.sub, displayName: p.name ?? 'ผู้ใช้ LINE', pictureUrl: p.picture });
  await startSession(user.id);
  const target = safeNext(next);
  return NextResponse.json({ redirect: user.role === 'citizen' && target ? target : homeFor(user.role) });
});

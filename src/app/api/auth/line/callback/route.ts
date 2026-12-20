import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { handle } from '@/lib/server/guard';
import { rateLimit } from '@/lib/server/ratelimit';
import { homeFor, safeNext, startSession } from '@/lib/server/session';
import { upsertLineUser } from '@/lib/server/users';

function fail(reason: string) {
  return NextResponse.redirect(new URL(`/login?error=${reason}`, process.env.APP_BASE_URL));
}

export const GET = handle(async (req: NextRequest) => {
  rateLimit(req, 'line-callback', 30, 10 * 60_000);
  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const jar = await cookies();
  const expected = jar.get('ms_oauth_state')?.value;
  jar.delete('ms_oauth_state');
  const next = safeNext(jar.get('ms_next')?.value);
  jar.delete('ms_next');
  if (!code || !state || !expected || state !== expected) return fail('invalid_state');

  const tokenRes = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: `${process.env.APP_BASE_URL}/api/auth/line/callback`,
      client_id: process.env.LINE_CHANNEL_ID!,
      client_secret: process.env.LINE_CHANNEL_SECRET!,
    }),
  });
  if (!tokenRes.ok) return fail('token_failed');
  const { access_token } = (await tokenRes.json()) as { access_token: string };

  const profileRes = await fetch('https://api.line.me/v2/profile', {
    headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!profileRes.ok) return fail('profile_failed');
  const profile = (await profileRes.json()) as {
    userId: string;
    displayName: string;
    pictureUrl?: string;
  };

  const user = await upsertLineUser({
    lineUserId: profile.userId,
    displayName: profile.displayName,
    pictureUrl: profile.pictureUrl,
  });
  await startSession(user.id);
  return NextResponse.redirect(new URL(user.role === 'citizen' && next ? next : homeFor(user.role), process.env.APP_BASE_URL));
});

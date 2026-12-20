import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { handle } from '@/lib/server/guard';
import { rateLimit } from '@/lib/server/ratelimit';
import { lineConfigured, safeNext } from '@/lib/server/session';

export const GET = handle(async (req: NextRequest) => {
  rateLimit(req, 'line-login', 30, 10 * 60_000);
  if (!lineConfigured()) {
    return NextResponse.redirect(new URL('/login?error=line_not_configured', process.env.APP_BASE_URL));
  }
  const state = randomBytes(16).toString('hex');
  (await cookies()).set('ms_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth/line',
    maxAge: 600,
  });
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  if (next) {
    (await cookies()).set('ms_next', next, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth/line',
      maxAge: 600,
    });
  }
  const url = new URL('https://access.line.me/oauth2/v2.1/authorize');
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', process.env.LINE_CHANNEL_ID!);
  url.searchParams.set('redirect_uri', `${process.env.APP_BASE_URL}/api/auth/line/callback`);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', 'profile');
  return NextResponse.redirect(url);
});

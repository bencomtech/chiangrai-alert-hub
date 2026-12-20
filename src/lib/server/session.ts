import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { db } from './db';
import type { Role, SessionUser } from '@/types/incident';

const COOKIE = 'ms_session';
const MAX_AGE = 60 * 60 * 24 * 7;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (>= 32 chars)');
  return new TextEncoder().encode(s);
}

export async function startSession(userId: string) {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

// The role is always read from the database, so changes by an admin apply immediately
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    const { rows } = await db.query(
      'SELECT id, display_name, picture_url, role FROM users WHERE id = $1',
      [payload.sub],
    );
    const r = rows[0];
    if (!r) return null;
    const areas = await db.query(
      'SELECT district, subdistrict FROM user_areas WHERE user_id = $1 ORDER BY district, subdistrict',
      [r.id],
    );
    return {
      id: r.id,
      displayName: r.display_name,
      pictureUrl: r.picture_url ?? undefined,
      role: r.role as Role,
      areas: areas.rows.map((a) => ({ district: a.district, subdistrict: a.subdistrict || undefined })),
    };
  } catch {
    return null;
  }
}

export function homeFor(role: Role) {
  return role === 'admin' ? '/war-room' : role === 'officer' ? '/officer' : '/';
}

export function lineConfigured() {
  return Boolean(process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET);
}

// Only same-site relative paths are allowed as post-login destinations
export function safeNext(v: string | null | undefined) {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') && !/^\/(login|liff)(\/|\?|$)/.test(v)
    ? v
    : null;
}

// Test login needs an explicit opt-in and is impossible in production or once LINE is configured
export function devLoginEnabled() {
  return process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_LOGIN === 'true' && !lineConfigured();
}

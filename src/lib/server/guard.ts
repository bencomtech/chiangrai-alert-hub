import { NextResponse } from 'next/server';
import { redirect } from 'next/navigation';
import { getCurrentUser } from './session';
import type { Role, SessionUser } from '@/types/incident';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function apiUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');
  if (roles && !roles.includes(user.role)) throw new HttpError(403, 'ไม่มีสิทธิ์ใช้งานส่วนนี้');
  return user;
}

// Cookies are SameSite=Lax; this additionally rejects state-changing requests from other origins
export function assertSameOrigin(req: Request) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  let ok = false;
  try {
    ok = !!origin && !!host && new URL(origin).host === host;
  } catch {}
  if (!ok) throw new HttpError(403, 'คำขอไม่ถูกต้อง');
}

export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      const req = args[0];
      if (req instanceof Request) assertSameOrigin(req);
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      console.error(e);
      return NextResponse.json({ error: 'เกิดข้อผิดพลาดของระบบ' }, { status: 500 });
    }
  };
}

// For server-component layouts: send visitors to the login page or their own home
export async function pageUser(roles: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!roles.includes(user.role)) redirect('/');
  return user;
}

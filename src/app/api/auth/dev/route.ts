import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/server/db';
import { assertSameOrigin } from '@/lib/server/guard';
import { rateLimit } from '@/lib/server/ratelimit';
import { devLoginEnabled, homeFor, safeNext, startSession } from '@/lib/server/session';
import type { Role } from '@/types/incident';

// Local development only: lets developers sign in without a LINE channel
export async function POST(req: NextRequest) {
  if (!devLoginEnabled()) {
    return NextResponse.json({ error: 'Not available' }, { status: 404 });
  }
  try {
    assertSameOrigin(req);
    rateLimit(req, 'dev-login', 20, 10 * 60_000);
  } catch {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const { role, next } = (await req.json()) as { role: Role; next?: string };
  if (!['citizen', 'officer', 'admin'].includes(role)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
  }
  const names: Record<Role, string> = {
    citizen: 'ประชาชน (ทดสอบ)',
    officer: 'เจ้าหน้าที่ (ทดสอบ)',
    admin: 'ผู้บริหาร (ทดสอบ)',
  };
  const { rows } = await db.query(
    `INSERT INTO users (line_user_id, display_name, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (line_user_id) DO UPDATE SET last_login_at = now()
     RETURNING id, role`,
    [`dev-${role}`, names[role], role],
  );
  if (role === 'officer') {
    await db.query(
      `INSERT INTO user_areas (user_id, district) SELECT $1, 'เมืองเชียงราย'
       WHERE NOT EXISTS (SELECT 1 FROM user_areas WHERE user_id = $1)`,
      [rows[0].id],
    );
  }
  await startSession(rows[0].id);
  return NextResponse.json({ redirect: (rows[0].role === 'citizen' && safeNext(next)) || homeFor(rows[0].role) });
}

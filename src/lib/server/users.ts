import { db } from './db';
import type { ManagedUser, Role } from '@/types/incident';

export async function upsertLineUser(input: {
  lineUserId: string;
  displayName: string;
  pictureUrl?: string;
}) {
  const admins = (process.env.ADMIN_LINE_USER_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isAdmin = admins.includes(input.lineUserId);
  const { rows } = await db.query(
    `INSERT INTO users (line_user_id, display_name, picture_url, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (line_user_id) DO UPDATE SET
       display_name = EXCLUDED.display_name,
       picture_url = EXCLUDED.picture_url,
       last_login_at = now(),
       role = CASE WHEN $5 THEN 'admin' ELSE users.role END
     RETURNING id, role`,
    [input.lineUserId, input.displayName, input.pictureUrl ?? null, isAdmin ? 'admin' : 'citizen', isAdmin],
  );
  return rows[0] as { id: string; role: Role };
}

export async function listUsers(): Promise<ManagedUser[]> {
  const { rows } = await db.query(
    'SELECT id, display_name, picture_url, role, created_at, last_login_at FROM users ORDER BY created_at DESC',
  );
  const areas = await db.query('SELECT user_id, district, subdistrict FROM user_areas ORDER BY district, subdistrict');
  return rows.map((r) => ({
    id: r.id,
    displayName: r.display_name,
    pictureUrl: r.picture_url ?? undefined,
    role: r.role,
    areas: areas.rows
      .filter((a) => a.user_id === r.id)
      .map((a) => ({ district: a.district, subdistrict: a.subdistrict || undefined })),
    createdAt: r.created_at.toISOString(),
    lastLoginAt: r.last_login_at.toISOString(),
  }));
}

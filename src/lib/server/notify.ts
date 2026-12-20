import { db } from './db';

const PUSH_URL = 'https://api.line.me/v2/bot/message/multicast';

export const notifyConfigured = () => !!process.env.LINE_MESSAGING_TOKEN;

// Best-effort: a notification failure must never break reporting or ingestion
async function push(lineUserIds: string[], text: string) {
  const token = process.env.LINE_MESSAGING_TOKEN;
  const ids = [...new Set(lineUserIds)].filter((id) => /^U[0-9a-f]{32}$/.test(id));
  if (!token || !ids.length) return;
  for (let i = 0; i < ids.length; i += 500) {
    try {
      const res = await fetch(PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to: ids.slice(i, i + 500), messages: [{ type: 'text', text: text.slice(0, 4900) }] }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) console.error('LINE push failed', res.status, await res.text().catch(() => ''));
    } catch (e) {
      console.error('LINE push error', e);
    }
  }
}

const baseUrl = () => (process.env.APP_BASE_URL ?? '').replace(/\/$/, '');

export async function notifyOfficers(district: string, subdistrict: string, text: string) {
  if (!notifyConfigured()) return;
  const { rows } = await db.query(
    `SELECT DISTINCT u.line_user_id FROM users u JOIN user_areas a ON a.user_id = u.id
     WHERE u.role = 'officer' AND a.district = $1 AND (a.subdistrict = '' OR a.subdistrict = $2)`,
    [district, subdistrict],
  );
  await push(
    rows.map((r) => r.line_user_id as string),
    `${text}\nเปิดรับงาน: ${baseUrl()}/officer`,
  );
}

export async function notifyUser(userId: string | null, text: string) {
  if (!userId || !notifyConfigured()) return;
  const { rows } = await db.query('SELECT line_user_id FROM users WHERE id = $1', [userId]);
  if (rows[0]) await push([rows[0].line_user_id], `${text}\n${baseUrl()}`);
}

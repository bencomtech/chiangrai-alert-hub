import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/server/db';
import { ingestAll } from '@/lib/server/ingest';

export const maxDuration = 120;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

// Scheduler (crontab, GitHub Actions, ...) calls this every ~15 min with `Authorization: Bearer $CRON_SECRET`.
// Each source is refreshed only when past its own TTL, so frequent calls stay cheap.
export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  await ingestAll(false, true);
  const { rows } = await db.query(
    'SELECT source, last_run_at, ok, message FROM ingest_runs ORDER BY source',
  );
  return NextResponse.json({ ok: rows.every((r) => r.ok), sources: rows });
}

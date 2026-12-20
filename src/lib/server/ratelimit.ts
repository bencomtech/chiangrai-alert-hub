import { HttpError } from './guard';

// In-memory fixed-window limiter: per server instance. Behind several instances, put a shared
// limit (reverse proxy / WAF) in front as well.
const buckets = new Map<string, { count: number; resetAt: number }>();

export function clientIp(req: Request) {
  // The first hop is set by the reverse proxy; make sure the proxy overwrites this header
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}

export function rateLimit(req: Request, name: string, max: number, windowMs: number) {
  const now = Date.now();
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  }
  const key = `${name}:${clientIp(req)}`;
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (++b.count > max) throw new HttpError(429, 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่');
}

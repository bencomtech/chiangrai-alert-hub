import { randomUUID } from 'node:crypto';
import { nearestTambon } from '@/lib/geo';
import { db } from './db';
import { HttpError } from './guard';
import { notifyOfficers, notifyUser } from './notify';
import type { Incident, IncidentType, RiskLevel, SessionUser } from '@/types/incident';

const TYPE_TITLE: Record<IncidentType, string> = {
  hotspot: 'พบไฟ/ควัน',
  water_quality: 'น้ำผิดปกติ',
  flood: 'น้ำหลาก/น้ำท่วม',
};

const SELECT = `
  SELECT i.*, a.display_name AS assignee_name
  FROM incidents i LEFT JOIN users a ON a.id = i.assigned_to`;

interface Row {
  id: string;
  code: string;
  type: IncidentType;
  title: string;
  district: string;
  subdistrict: string;
  lat: number;
  lng: number;
  risk_level: RiskLevel;
  source: string;
  status: Incident['status'];
  description: string;
  reported_at: Date;
  accepted_at: Date | null;
  resolved_at: Date | null;
  evidence_file: string | null;
  resolution_file: string | null;
  assignee_name: string | null;
  reported_by: string | null;
  assigned_to: string | null;
}

function toIncident(r: Row, userId?: string, owner: 'reporter' | 'assignee' = 'reporter'): Incident {
  return {
    id: r.id,
    code: r.code,
    type: r.type,
    title: r.title,
    district: r.district,
    subdistrict: r.subdistrict,
    coordinates: [r.lat, r.lng],
    riskLevel: r.risk_level,
    source: r.source,
    assignedTo: r.assignee_name ?? `ทีม ต.${r.subdistrict} อ.${r.district}`,
    status: r.status,
    description: r.description,
    reportedAt: r.reported_at.toISOString(),
    acceptedAt: r.accepted_at?.toISOString(),
    resolvedAt: r.resolved_at?.toISOString(),
    evidenceImage: r.evidence_file ? `/api/files/${r.evidence_file}` : undefined,
    resolutionImage: r.resolution_file ? `/api/files/${r.resolution_file}` : undefined,
    mine: userId ? (owner === 'assignee' ? r.assigned_to : r.reported_by) === userId : undefined,
  };
}

// Public/citizen view: unverified citizen reports stay hidden until an officer accepts them
// (except the reporter's own). Auto/system alerts and the reporter's own reports keep their
// descriptions; other citizens' reports strip free text/photos and blur coordinates (~1 km).
// Resolved incidents older than 14 days are omitted from the public feed (except the user's own).
export async function listPublicIncidents(user: SessionUser | null): Promise<Incident[]> {
  const { rows } = await db.query<Row>(
    `${SELECT}
     WHERE (i.reported_by IS NULL OR i.status <> 'pending' OR i.reported_by = $1)
       AND (i.status <> 'resolved' OR COALESCE(i.resolved_at, i.reported_at) > now() - interval '14 days' OR i.reported_by = $1)
     ORDER BY (i.status = 'resolved'), i.reported_at DESC LIMIT 200`,
    [user?.id ?? null],
  );
  // Citizen reports are blurred to ~1 km so a pin cannot reveal the reporter's home
  const blur = (n: number) => Math.round(n * 100) / 100;
  return rows.map((r) => {
    const base = toIncident(r, user?.id);
    const isAuto = r.reported_by === null;
    const isMine = !!base.mine;
    return {
      ...base,
      coordinates: (!isAuto && !isMine ? [blur(r.lat), blur(r.lng)] : [r.lat, r.lng]) as [number, number],
      description: isAuto || isMine ? base.description : '',
      assignedTo: '',
      evidenceImage: isMine ? base.evidenceImage : undefined,
      resolutionImage: isMine ? base.resolutionImage : undefined,
    };
  });
}

export async function listIncidents(user: SessionUser): Promise<Incident[]> {
  const officer = user.role === 'officer';
  const params: string[] = [];
  const where: string[] = [];
  if (officer) {
    // An officer without any assigned area sees nothing
    const parts = user.areas.map((a) => {
      params.push(a.district);
      const d = `i.district = $${params.length}`;
      if (!a.subdistrict) return d;
      params.push(a.subdistrict);
      return `(${d} AND i.subdistrict = $${params.length})`;
    });
    where.push(parts.length ? `(${parts.join(' OR ')})` : 'false');
  }
  const { rows } = await db.query<Row>(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY (i.status = 'resolved'), i.reported_at DESC LIMIT 500`,
    params,
  );
  return rows.map((r) => toIncident(r, user.id, 'assignee'));
}

const MAGIC: [string, number[], string][] = [
  ['jpg', [0xff, 0xd8, 0xff], 'image/jpeg'],
  ['png', [0x89, 0x50, 0x4e, 0x47], 'image/png'],
  ['webp', [0x52, 0x49, 0x46, 0x46], 'image/webp'],
];

export async function saveImage(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new HttpError(400, 'ไฟล์รูปใหญ่เกิน 8 MB');
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = MAGIC.find(([, sig]) => sig.every((b, idx) => buf[idx] === b));
  if (!kind) throw new HttpError(400, 'รองรับเฉพาะไฟล์รูป JPG, PNG, WebP');
  const name = `${randomUUID()}.${kind[0]}`;
  await db.query('INSERT INTO uploads (name, data) VALUES ($1, $2)', [name, buf]);
  return name;
}

export async function readImage(name: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) throw new HttpError(404, 'ไม่พบไฟล์');
  const ext = name.split('.')[1];
  const type = MAGIC.find(([e]) => e === ext)![2];
  const { rows } = await db.query('SELECT data FROM uploads WHERE name = $1', [name]);
  if (!rows[0]) throw new HttpError(404, 'ไม่พบไฟล์');
  return { data: rows[0].data as Buffer, type };
}

export async function createCitizenIncident(
  user: SessionUser,
  input: { type: IncidentType; lat: number; lng: number; description: string },
  photo: File | null,
) {
  if (!(input.type in TYPE_TITLE)) throw new HttpError(400, 'ประเภทเหตุไม่ถูกต้อง');
  const place = Number.isFinite(input.lat) && Number.isFinite(input.lng) ? nearestTambon(input.lat, input.lng) : null;
  if (!place) throw new HttpError(400, 'ตำแหน่งอยู่นอกพื้นที่ จ.เชียงราย');
  const description = input.description.trim().slice(0, 1000);
  if (description.length < 5) throw new HttpError(400, 'กรุณาอธิบายเหตุอย่างน้อยเล็กน้อย');

  const recent = await db.query(
    `SELECT count(*)::int AS n FROM incidents WHERE reported_by = $1 AND reported_at > now() - interval '1 hour'`,
    [user.id],
  );
  if (recent.rows[0].n >= 5) throw new HttpError(429, 'แจ้งเหตุถี่เกินไป กรุณารอสักครู่');

  const evidence = photo ? await saveImage(photo) : null;
  const { district, tambon: subdistrict } = place;
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO incidents (type, title, district, subdistrict, lat, lng, risk_level, source, description, reported_by, evidence_file)
       VALUES ($1,$2,$3,$4,$5,$6,'medium','ประชาชนแจ้งเหตุ',$7,$8,$9) RETURNING id`,
      [
        input.type,
        `${TYPE_TITLE[input.type]} ที่ ต.${subdistrict} อ.${district}`,
        district,
        subdistrict,
        input.lat,
        input.lng,
        description,
        user.id,
        evidence,
      ],
    );
    await client.query(
      `INSERT INTO incident_events (incident_id, actor_id, action, lat, lng, evidence_file) VALUES ($1,$2,'created',$3,$4,$5)`,
      [rows[0].id, user.id, input.lat, input.lng, evidence],
    );
    await client.query('COMMIT');
    await notifyOfficers(
      district,
      subdistrict,
      `🚨 มีผู้แจ้งเหตุใหม่: ${TYPE_TITLE[input.type]} ต.${subdistrict} อ.${district}`,
    );
    return rows[0].id as string;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

function assertCanWork(user: SessionUser, district: string, subdistrict: string) {
  if (user.role === 'admin') return;
  if (user.role !== 'officer') throw new HttpError(403, 'ไม่มีสิทธิ์');
  if (!user.areas.some((a) => a.district === district && (!a.subdistrict || a.subdistrict === subdistrict))) {
    throw new HttpError(403, 'งานนี้อยู่นอกพื้นที่ที่รับผิดชอบ');
  }
}

export async function acceptIncident(user: SessionUser, id: string) {
  const found = await db.query('SELECT district, subdistrict FROM incidents WHERE id = $1', [id]);
  if (!found.rows[0]) throw new HttpError(404, 'ไม่พบงาน');
  assertCanWork(user, found.rows[0].district, found.rows[0].subdistrict);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE incidents SET status='accepted', assigned_to=$2, accepted_at=now() WHERE id=$1 AND status='pending' RETURNING lat, lng, code, reported_by`,
      [id, user.id],
    );
    if (!upd.rows[0]) throw new HttpError(409, 'งานนี้ถูกรับไปแล้ว');
    await client.query(`INSERT INTO incident_events (incident_id, actor_id, action) VALUES ($1,$2,'accepted')`, [
      id,
      user.id,
    ]);
    await client.query('COMMIT');
    await notifyUser(upd.rows[0].reported_by, `✅ เจ้าหน้าที่รับเรื่อง ${upd.rows[0].code} ของคุณแล้ว และกำลังดำเนินการ`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function resolveIncident(
  user: SessionUser,
  id: string,
  photo: File | null,
  where: { lat: number | null; lng: number | null },
  note: string,
) {
  if (!photo) throw new HttpError(400, 'ต้องแนบรูปถ่ายหน้างานเพื่อปิดงาน');
  const found = await db.query('SELECT district, subdistrict, assigned_to, status FROM incidents WHERE id = $1', [id]);
  const inc = found.rows[0];
  if (!inc) throw new HttpError(404, 'ไม่พบงาน');
  assertCanWork(user, inc.district, inc.subdistrict);
  if (user.role === 'officer' && inc.assigned_to !== user.id) {
    throw new HttpError(403, 'ต้องเป็นผู้รับงานนี้เท่านั้นจึงจะปิดงานได้');
  }
  const evidence = await saveImage(photo);
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE incidents SET status='resolved', resolved_at=now(), resolution_file=$2 WHERE id=$1 AND status='accepted' RETURNING id, code, reported_by`,
      [id, evidence],
    );
    if (!upd.rows[0]) throw new HttpError(409, 'ต้องรับงานก่อนจึงจะปิดงานได้');
    await client.query(
      `INSERT INTO incident_events (incident_id, actor_id, action, note, lat, lng, evidence_file) VALUES ($1,$2,'resolved',$3,$4,$5,$6)`,
      [id, user.id, note.slice(0, 500) || null, where.lat, where.lng, evidence],
    );
    await client.query('COMMIT');
    await notifyUser(upd.rows[0].reported_by, `🏁 เรื่อง ${upd.rows[0].code} ที่คุณแจ้งได้รับการแก้ไขเรียบร้อยแล้ว ขอบคุณที่ช่วยแจ้งเหตุ`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

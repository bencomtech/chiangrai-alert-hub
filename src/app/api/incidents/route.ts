import { NextRequest, NextResponse } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import { rateLimit } from '@/lib/server/ratelimit';
import { getCurrentUser } from '@/lib/server/session';
import { createCitizenIncident, listIncidents, listPublicIncidents } from '@/lib/server/incidents';
import type { IncidentType } from '@/types/incident';

export const GET = handle(async (req: NextRequest) => {
  rateLimit(req, 'incidents-read', 120, 60_000);
  const user = await getCurrentUser();
  const staff = user && user.role !== 'citizen';
  return NextResponse.json({
    incidents: staff ? await listIncidents(user) : await listPublicIncidents(user),
  });
});

export const POST = handle(async (req: NextRequest) => {
  rateLimit(req, 'incidents-write', 10, 60 * 60_000);
  const user = await apiUser();
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, 'ข้อมูลไม่ถูกต้อง');
  const photo = form.get('photo');
  const id = await createCitizenIncident(
    user,
    {
      type: String(form.get('type')) as IncidentType,
      lat: Number(form.get('lat')),
      lng: Number(form.get('lng')),
      description: String(form.get('description') ?? ''),
    },
    photo instanceof File && photo.size > 0 ? photo : null,
  );
  return NextResponse.json({ id }, { status: 201 });
});

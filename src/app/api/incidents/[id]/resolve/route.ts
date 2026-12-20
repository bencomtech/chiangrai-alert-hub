import { NextRequest, NextResponse } from 'next/server';
import { apiUser, handle, HttpError } from '@/lib/server/guard';
import { resolveIncident } from '@/lib/server/incidents';

const num = (v: FormDataEntryValue | null) => {
  const n = v === null || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

export const POST = handle(
  async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
    const user = await apiUser(['officer', 'admin']);
    const form = await req.formData().catch(() => null);
    if (!form) throw new HttpError(400, 'ข้อมูลไม่ถูกต้อง');
    const photo = form.get('photo');
    await resolveIncident(
      user,
      (await ctx.params).id,
      photo instanceof File && photo.size > 0 ? photo : null,
      { lat: num(form.get('lat')), lng: num(form.get('lng')) },
      String(form.get('note') ?? ''),
    );
    return NextResponse.json({ ok: true });
  },
);

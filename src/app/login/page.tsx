import { redirect } from 'next/navigation';
import { getCurrentUser, homeFor, devLoginEnabled, lineConfigured, safeNext } from '@/lib/server/session';
import DevLogin from './DevLogin';

const ERRORS: Record<string, string> = {
  line_not_configured: 'ยังไม่ได้ตั้งค่า LINE Login บนเซิร์ฟเวอร์',
  invalid_state: 'การเข้าสู่ระบบหมดอายุ กรุณาลองใหม่',
  token_failed: 'LINE ปฏิเสธการเข้าสู่ระบบ กรุณาลองใหม่',
  profile_failed: 'ดึงข้อมูลโปรไฟล์จาก LINE ไม่สำเร็จ',
};

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const user = await getCurrentUser();
  const { error, next: rawNext } = await searchParams;
  const next = safeNext(typeof rawNext === 'string' ? rawNext : null);
  if (user) redirect(user.role === 'citizen' && next ? next : homeFor(user.role));
  const message = typeof error === 'string' ? (ERRORS[error] ?? 'เข้าสู่ระบบไม่สำเร็จ') : null;
  const line = lineConfigured();
  const dev = devLoginEnabled();

  return (
    <div className="flex flex-1 items-center justify-center p-5">
      <div className="rise w-full max-w-sm rounded-2xl bg-white p-6 shadow-md ring-1 ring-slate-200">
        <h1 className="text-xl font-bold text-slate-900">เข้าสู่ระบบ</h1>
        <p className="mt-1 text-sm text-slate-600">ใช้บัญชี LINE ของคุณเพื่อแจ้งเหตุหรือเข้าใช้งานในฐานะเจ้าหน้าที่</p>
        {message && (
          <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>
        )}
        <a
          href={`/api/auth/line/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}
          aria-disabled={!line}
          className={`mt-5 flex w-full items-center justify-center rounded-xl bg-[#06c755] py-3 font-semibold text-white ${
            line ? 'hover:bg-[#05b34c]' : 'pointer-events-none opacity-40'
          }`}
        >
          เข้าสู่ระบบด้วย LINE
        </a>
        {!line && (
          <p className="mt-2 text-xs text-slate-500">
            ต้องตั้งค่า LINE_CHANNEL_ID และ LINE_CHANNEL_SECRET ใน .env.local ก่อน
          </p>
        )}
        {dev && <DevLogin next={next} />}
      </div>
    </div>
  );
}

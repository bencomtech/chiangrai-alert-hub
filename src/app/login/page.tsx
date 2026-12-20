import { redirect } from 'next/navigation';
import { MessageCircle } from 'lucide-react';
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
    <div className="flex flex-1 flex-col bg-gradient-to-b from-[#0b1f3a] via-[#0b1f3a] to-slate-100 bg-[length:100%_320px] bg-no-repeat">
      <div className="stagger mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-8">
        <div className="mb-6 text-center text-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" className="mx-auto h-20 w-20 drop-shadow-lg" />
          <h1 className="mt-3 text-2xl font-bold">ศูนย์เฝ้าระวัง จ.เชียงราย</h1>
          <p className="mt-1 text-sm text-slate-300">ไฟป่า ฝุ่น น้ำท่วม คุณภาพน้ำ ในที่เดียว</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
          <h2 className="text-lg font-bold text-slate-900">เข้าสู่ระบบ</h2>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
            <li>✓ แจ้งเหตุพร้อมพิกัดและรูปถ่าย</li>
            <li>✓ รับแจ้งเตือนความคืบหน้าทาง LINE</li>
            <li>✓ ไม่เก็บรหัสผ่าน ใช้บัญชี LINE ของคุณ</li>
          </ul>
          {message && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>
          )}
          <a
            href={`/api/auth/line/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}
            aria-disabled={!line}
            className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#06c755] py-3.5 text-base font-semibold text-white shadow-md shadow-green-600/20 ${
              line ? 'hover:bg-[#05b34c]' : 'pointer-events-none opacity-40'
            }`}
          >
            <MessageCircle size={22} />
            เข้าสู่ระบบด้วย LINE
          </a>
          {!line && (
            <p className="mt-2 text-xs text-slate-500">
              ต้องตั้งค่า LINE_CHANNEL_ID และ LINE_CHANNEL_SECRET ใน .env.local ก่อน
            </p>
          )}
          {dev && <DevLogin next={next} />}
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          เมื่อเข้าสู่ระบบ ถือว่ายอมรับ{' '}
          <a href="/terms" className="underline">เงื่อนไขการใช้งาน</a> และ{' '}
          <a href="/privacy" className="underline">นโยบายความเป็นส่วนตัว</a>
        </p>
      </div>
    </div>
  );
}

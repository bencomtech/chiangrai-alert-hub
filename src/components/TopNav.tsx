import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { getCurrentUser, homeFor } from '@/lib/server/session';
import NavUser from './NavUser';

export default async function TopNav() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-[1000] bg-navy-900 text-white shadow-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
        <Link href={user ? homeFor(user.role) : '/'} className="flex min-w-0 flex-1 basis-0 items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
            <ShieldCheck size={20} />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold sm:text-base">
              ศูนย์เฝ้าระวัง จ.เชียงราย
            </span>
            <span className="hidden text-xs text-slate-300 lg:block">
              นำร่องรับแจ้งเหตุโดยที่ว่าการอำเภอแม่สรวย
            </span>
          </span>
        </Link>
        {user ? (
          <NavUser user={user} />
        ) : (
          <Link
            href="/login"
            className="shrink-0 whitespace-nowrap rounded-lg bg-white/10 px-4 py-2 text-sm font-medium ring-1 ring-white/20 hover:bg-white/20"
          >
            เข้าสู่ระบบ
          </Link>
        )}
      </div>
    </header>
  );
}

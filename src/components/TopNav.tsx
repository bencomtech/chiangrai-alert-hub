import Link from 'next/link';
import { getCurrentUser, homeFor } from '@/lib/server/session';
import NavUser from './NavUser';

export default async function TopNav() {
  const user = await getCurrentUser();
  return (
    <header className="sticky top-0 z-[1000] bg-navy-900 text-white shadow-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5">
        <Link href={user ? homeFor(user.role) : '/'} className="flex min-w-0 flex-1 basis-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={36} height={36} className="h-9 w-9 shrink-0" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-semibold sm:text-base">
              ศูนย์เฝ้าระวัง จ.เชียงราย
            </span>
            <span className="hidden text-xs text-slate-300 lg:block">
              แจ้งเหตุและเฝ้าระวังทั้ง 18 อำเภอ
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

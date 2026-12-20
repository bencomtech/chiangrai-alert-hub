'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import type { SessionUser } from '@/types/incident';

const ROLE_LABEL = { citizen: 'ประชาชน', officer: 'เจ้าหน้าที่', admin: 'ผู้บริหาร' } as const;

const LINKS = {
  admin: [
    { href: '/war-room', label: 'ห้องสั่งการ' },
    { href: '/war-room/users', label: 'ผู้ใช้และสิทธิ์' },
    { href: '/', label: 'หน้าสาธารณะ' },
  ],
  officer: [
    { href: '/officer', label: 'งานของฉัน' },
    { href: '/', label: 'หน้าสาธารณะ' },
  ],
  citizen: [],
} as const;

export default function NavUser({ user }: { user: SessionUser }) {
  const pathname = usePathname();
  const router = useRouter();

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  };

  return (
    <>
      {LINKS[user.role].length > 0 && (
        <nav className="order-last flex w-full gap-1 rounded-xl bg-white/10 p-1 sm:order-none sm:w-auto">
          {LINKS[user.role].map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? 'page' : undefined}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-center text-sm font-medium sm:flex-none ${
                pathname === l.href ? 'bg-white text-navy-900' : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
      <div className="flex items-center gap-2">
        {user.pictureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.pictureUrl} alt="" className="h-8 w-8 rounded-full" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-sm font-semibold">
            {user.displayName.slice(0, 1)}
          </span>
        )}
        <span className="hidden text-right leading-tight sm:block">
          <span className="block max-w-40 truncate text-sm font-medium">{user.displayName}</span>
          <span className="block text-xs text-slate-300">
            {ROLE_LABEL[user.role]}
            {user.role === 'officer' && user.areas.length
              ? ` · ${user.areas.length === 1 ? `อ.${user.areas[0].district}` : `${user.areas.length} พื้นที่`}`
              : ''}
          </span>
        </span>
        <button
          onClick={logout}
          aria-label="ออกจากระบบ"
          className="rounded-lg p-2 text-slate-200 hover:bg-white/10"
        >
          <LogOut size={18} />
        </button>
      </div>
    </>
  );
}

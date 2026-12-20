import type { Metadata } from 'next';
import { IBM_Plex_Sans_Thai } from 'next/font/google';
import TopNav from '@/components/TopNav';
import './globals.css';

const plex = IBM_Plex_Sans_Thai({
  variable: '--font-plex',
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'ศูนย์เฝ้าระวัง จ.เชียงราย',
  description: 'ข้อมูลฝุ่น น้ำ และสารหนู จ.เชียงราย พร้อมระบบแจ้งเหตุทั้ง 18 อำเภอ',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="th" className={`${plex.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <TopNav />
        <main className="flex flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}

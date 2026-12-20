import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Thai } from 'next/font/google';
import TopNav from '@/components/TopNav';
import './globals.css';

const plex = IBM_Plex_Sans_Thai({
  variable: '--font-plex',
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
});

const DESCRIPTION = 'ข้อมูลไฟป่า ฝุ่น น้ำท่วม และสารหนูในแม่น้ำ จ.เชียงราย พร้อมระบบแจ้งเหตุทั้ง 18 อำเภอ';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://chiangrai-alert-hub.vercel.app'),
  title: { default: 'ศูนย์เฝ้าระวัง จ.เชียงราย', template: '%s' },
  description: DESCRIPTION,
  applicationName: 'ศูนย์เฝ้าระวัง จ.เชียงราย',
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    siteName: 'ศูนย์เฝ้าระวัง จ.เชียงราย',
    title: 'ศูนย์เฝ้าระวัง จ.เชียงราย',
    description: DESCRIPTION,
  },
  twitter: { card: 'summary_large_image', title: 'ศูนย์เฝ้าระวัง จ.เชียงราย', description: DESCRIPTION },
};

export const viewport: Viewport = { themeColor: '#0b1f3a', width: 'device-width', initialScale: 1, maximumScale: 1 };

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

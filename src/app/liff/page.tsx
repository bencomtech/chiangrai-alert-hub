'use client';

import { useEffect, useState } from 'react';

const LIFF_ID = process.env.NEXT_PUBLIC_LIFF_ID ?? '2013296930-P2bXusfw';

export default function LiffPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { default: liff } = await import('@line/liff');
        await liff.init({ liffId: LIFF_ID });
        if (cancelled) return;
        if (!liff.isLoggedIn()) return liff.login({ redirectUri: window.location.href });
        const idToken = liff.getIDToken();
        if (!idToken) throw new Error('ไม่พบข้อมูลจาก LINE');
        // Read ?next= after liff.init() because the LIFF SDK restores liff.state into window.location.search
        const next = new URLSearchParams(window.location.search).get('next');
        const res = await fetch('/api/auth/liff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, next }),
        });
        const body = (await res.json()) as { redirect?: string; error?: string };
        if (!res.ok || !body.redirect) throw new Error(body.error ?? 'เข้าสู่ระบบไม่สำเร็จ');
        window.location.replace(body.redirect);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'เข้าสู่ระบบไม่สำเร็จ');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      {error ? (
        <>
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
          <a href="/login" className="text-sm font-medium text-sky-700 underline">เข้าสู่ระบบด้วยวิธีอื่น</a>
        </>
      ) : (
        <>
          <span className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-[#0b1f3a]" />
          <p className="text-sm text-slate-600">กำลังเข้าสู่ระบบด้วย LINE...</p>
        </>
      )}
    </div>
  );
}

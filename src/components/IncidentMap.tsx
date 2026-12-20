'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import type { MapProps } from './IncidentMapInner';

const Inner = dynamic(() => import('./IncidentMapInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-sm text-slate-500">
      กำลังโหลดแผนที่...
    </div>
  ),
});

// With cacheComponents, hidden routes keep state but run effect cleanup, which destroys the
// Leaflet map. Remounting the map whenever effects re-run avoids a half-destroyed instance.
export default function IncidentMap(props: MapProps) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setActive(true));
    return () => {
      cancelAnimationFrame(id);
      setActive(false);
    };
  }, []);
  return active ? <Inner {...props} /> : null;
}

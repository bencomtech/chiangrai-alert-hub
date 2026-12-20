'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) window.location.assign('/login');
    throw new Error(body.error ?? 'เกิดข้อผิดพลาด กรุณาลองใหม่');
  }
  return body as T;
}

// Loads `url` immediately and refreshes it every `intervalMs` so every role sees changes quickly
export function usePolling<T>(url: string, intervalMs = 10000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    try {
      const next = await apiFetch<T>(url);
      if (alive.current) {
        setData(next);
        setError(null);
      }
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'เกิดข้อผิดพลาด');
    }
  }, [url]);

  useEffect(() => {
    alive.current = true;
    const first = setTimeout(reload, 0);
    const timer = setInterval(reload, intervalMs);
    return () => {
      alive.current = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [reload, intervalMs]);

  return { data, error, reload };
}

// Phone photos are several MB; shrink before upload
export async function shrinkImage(file: File, maxSide = 1600): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
  return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
}

export type PositionResult = { pos: [number, number] } | { error: 'denied' | 'unavailable' };

export function locate(): Promise<PositionResult> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ error: 'unavailable' });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ pos: [p.coords.latitude, p.coords.longitude] }),
      (e) => resolve({ error: e.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
    );
  });
}

export async function currentPosition(): Promise<[number, number] | null> {
  const r = await locate();
  return 'pos' in r ? r.pos : null;
}

import type { Catalog, Loaded } from 'formulast/runtime';
import { useEffect, useState } from 'react';

export type Site = Catalog & { frames: string };

export class Missing extends Error {}

const cache = new Map<string, Promise<any>>();
function load<T>(url: string): Promise<T> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (r.status === 404) throw new Missing();
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
    if (cache.size > 40) cache.delete([...cache.keys()][1]);
  }
  return p;
}

export const loadSite = () => load<Site>('/api/catalog');
export const loadFormula = (id: string, version?: string) =>
  load<Loaded>(`/api/formulas/${encodeURIComponent(id)}${version ? `?v=${version}` : ''}`);

export const frameOrigin = () =>
  document.querySelector<HTMLMetaElement>('meta[name="formulast-frames"]')?.content;

export type Got<T> = { data?: T; error?: Error; retry: () => void };

export function useLoad<T>(key: string, get: () => Promise<T>): Got<T> {
  const [n, retry] = useState(0);
  const [got, set] = useState<{ key: string; data?: T; error?: Error }>();
  useEffect(() => {
    let live = true;
    get().then(
      (data) => live && set({ key, data }),
      (error) => live && set({ key, error }),
    );
    return () => {
      live = false;
    };
  }, [key, n]);
  return { ...(got?.key === key ? got : {}), retry: () => retry((x) => x + 1) };
}

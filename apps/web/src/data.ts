import {
  CATEGORIES,
  type Catalog,
  type Category,
  createSearch,
  type Entry,
  type Loaded,
  popularFirst,
  type Search,
  SUBJECTS,
  type Subject,
  subjectOf,
} from 'formulast/runtime';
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

/** What the pages derive from one catalog, worked out once. */
export interface Index {
  search: Search;
  byId: Map<string, Entry>;
  /** Entries of each category, well-known first. */
  in: Map<string, Entry[]>;
  /** Subjects that hold any formula, each with only its filled categories. */
  subjects: { subject: Subject; categories: Category[]; count: number }[];
}

const indexes = new WeakMap<Site, Index>();
export function indexOf(site: Site): Index {
  let ix = indexes.get(site);
  if (ix) return ix;
  const groups = new Map<string, Entry[]>();
  for (const e of site.formulas) {
    const g = groups.get(e.category);
    if (g) g.push(e);
    else groups.set(e.category, [e]);
  }
  for (const [k, g] of groups) groups.set(k, popularFirst(g));
  const filled = CATEGORIES.filter((c) => groups.has(c.id));
  const subjects = [...new Set([...SUBJECTS, ...filled.map((c) => subjectOf(c.id))])]
    .map((subject) => {
      const categories = filled
        .filter((c) => subjectOf(c.id) === subject)
        .sort((a, b) => subject.categories.indexOf(a.id) - subject.categories.indexOf(b.id));
      const count = categories.reduce((n, c) => n + groups.get(c.id)!.length, 0);
      return { subject, categories, count };
    })
    .filter((s) => s.count);
  let search: Search | undefined;
  ix = {
    get search() {
      search ??= createSearch(site.formulas);
      return search;
    },
    byId: new Map(site.formulas.map((e) => [e.id, e])),
    in: groups,
    subjects,
  };
  indexes.set(site, ix);
  return ix;
}

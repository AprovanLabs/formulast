import type { Outcome, Specs } from '../core/formula';
import { categoryOf } from './categories';

/** What the catalog lists for each formula. */
export interface Entry {
  /** The folder name, unique across the catalog. */
  id: string;
  category: string;
  title: string;
  summary: string;
  tags: string[];
  /** Labels of inputs and outputs, for search. */
  terms: string;
}

export interface Catalog {
  /** Changes whenever any formula does. */
  version: string;
  formulas: Entry[];
}

/** One formula as the browser loads it. */
export interface Loaded extends Specs {
  id: string;
  category: string;
  /** The name agents call it by. */
  tool: string;
  /** The program the sandbox runs. */
  program: string;
  /** Content hash of its frame. */
  frame: string;
  /** The result of the first example. */
  initial: Outcome;
  related: string[];
}

const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
/** `finance/loan-payment` is called `finance.loanPayment`. */
export const toolName = (category: string, id: string) => `${category}.${camel(id)}`;

export function entryOf(id: string, category: string, s: Specs): Entry {
  const labels = [...Object.values(s.inputs), ...Object.values(s.outputs)].map((f) => f.label);
  return {
    id,
    category,
    title: s.title,
    summary: s.summary,
    tags: s.tags,
    terms: [...new Set(labels)].join(' '),
  };
}

const STOP = new Set(
  'a an and are as at be by calculate calculator compute do does find for formula from get how i in is it many much my of on or the to what when with'.split(
    ' ',
  ),
);

const stem = (w: string) =>
  w.length > 4 && w.endsWith('ies')
    ? `${w.slice(0, -3)}y`
    : w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
      ? w.slice(0, -1)
      : w;

export const words = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem);

const SAME = [
  ['loan', 'mortgage', 'borrow', 'lending'],
  ['percent', 'percentage', 'pct'],
  ['convert', 'conversion', 'converter'],
  ['money', 'cost', 'price'],
  ['average', 'mean'],
  ['interest', 'apr', 'apy'],
  ['hex', 'hexadecimal'],
  ['binary', 'base'],
  ['day', 'date'],
  ['profit', 'margin'],
  ['bmi', 'weight'],
  ['ip', 'ipv4', 'cidr', 'subnet'],
].map((g) => g.map(stem));
const alike = (w: string) => SAME.find((g) => g.includes(w))?.filter((x) => x !== w) ?? [];

function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return (
    x.slice(1) === y.slice(1) ||
    x.slice(1) === y ||
    x === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  );
}

interface Indexed {
  e: Entry;
  title: string;
  fields: [string[], number][];
}

export interface Search {
  /** Best matches first. An empty query returns everything in catalog order. */
  find(query: string, category?: string): Entry[];
  related(id: string, count?: number): Entry[];
}

export function createSearch(entries: Entry[]): Search {
  const index: Indexed[] = entries.map((e) => ({
    e,
    title: words(e.title).join(' '),
    fields: [
      [words(`${e.title} ${e.id}`), 10],
      [words(e.tags.join(' ')), 6],
      [words(e.summary), 3],
      [words(categoryOf(e.category)?.title ?? e.category), 2],
      [words(e.terms), 1.5],
    ],
  }));

  const score = (ix: Indexed, w: string) => {
    let best = 0;
    const others = alike(w);
    for (const [list, weight] of ix.fields) {
      if (weight <= best) continue;
      for (const t of list) {
        const m =
          t === w ? 1 : t.startsWith(w) ? 0.7 : others.includes(t) ? 0.5 : near(w, t) ? 0.4 : 0;
        if (m * weight > best) best = m * weight;
      }
    }
    return best;
  };

  return {
    find(query, category) {
      const pool = category ? index.filter((i) => i.e.category === category) : index;
      const all = words(query.slice(0, 200));
      if (!all.length) return pool.map((i) => i.e);
      const kept = all.filter((w) => !STOP.has(w));
      const q = [...new Set(kept.length ? kept : all)].slice(0, 12);
      const whole = all.join(' ');
      const hits: { e: Entry; s: number; n: number }[] = [];
      for (const ix of pool) {
        let s = 0;
        let n = 0;
        for (const w of q) {
          const v = score(ix, w);
          if (v) n++;
          s += v;
        }
        if (!n) continue;
        if (ix.title === whole) s += 30;
        else if (ix.title.startsWith(whole)) s += 8;
        else if (ix.title.includes(whole)) s += 4;
        hits.push({ e: ix.e, s: s * (n / q.length) ** 2, n });
      }
      // When something matches every word, weaker partial matches only add noise.
      const full = hits.some((h) => h.n === q.length);
      return hits
        .filter((h) => !full || h.n === q.length || q.length > 2)
        .sort((a, b) => b.s - a.s || a.e.title.localeCompare(b.e.title, 'en'))
        .map((h) => h.e);
    },
    related(id, count = 4) {
      const me = entries.find((e) => e.id === id);
      if (!me) return [];
      const tags = new Set(me.tags.map((t) => t.toLowerCase()));
      return entries
        .filter((e) => e.id !== id)
        .map((e) => ({
          e,
          s:
            e.tags.filter((t) => tags.has(t.toLowerCase())).length * 2 +
            (e.category === me.category ? 1.5 : 0),
        }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s || a.e.title.localeCompare(b.e.title, 'en'))
        .slice(0, count)
        .map((x) => x.e);
    },
  };
}

import { changesOf, type Spec } from '../core/fields';
import type { Outcome, Specs } from '../core/formula';
import { categoryOf } from './categories';
import type { Preview } from './curation';

/** What the catalog lists for each formula. */
export interface Entry {
  /** The folder name, unique across the catalog. */
  id: string;
  category: string;
  title: string;
  summary: string;
  tags: string[];
  /** Words from the labels of inputs, outputs, and their options, for search. */
  terms: string;
  /** The first example and its result, for lists. */
  preview?: Preview;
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

const labelsOf = (f: Spec): string[] => [
  f.label,
  ...Object.values(f.options ?? {}),
  ...changesOf(f).flatMap(([, , c]) => (c.label ? [c.label] : [])),
  ...Object.values(f.columns ?? {}).flatMap(labelsOf),
];

export function entryOf(id: string, category: string, s: Specs): Entry {
  const known = new Set(words(`${s.title} ${id} ${s.tags.join(' ')} ${s.summary}`));
  const terms = new Set<string>();
  for (const f of [...Object.values(s.inputs), ...Object.values(s.outputs)])
    for (const l of labelsOf(f))
      for (const w of split(l)) if (!STOP.has(w) && !known.has(stem(w))) terms.add(w);
  return {
    id,
    category,
    title: s.title,
    summary: s.summary,
    tags: s.tags,
    terms: [...terms].join(' '),
  };
}

const STOP = new Set(
  (
    'a about am an and are as at be been by calculate calculating calculation calculator can ' +
    'compute could did do does doing figure find for formula from get give had has have how i ' +
    'if in into is it its many me much my need of on or our should tell than that the their ' +
    'there these this to us was we were what whats when where which who whom why will with ' +
    'would you your im ive want know please each per'
  ).split(' '),
);

/** Words that often pad a question but still mean something. */
const WEAK = new Set(
  'long take takes time use using make one two three number value amount work out up go way best good'.split(
    ' ',
  ),
);

const SUFFIXES = ['ations', 'ation', 'ments', 'ment', 'ings', 'ing', 'ers', 'er', 'ed', 'ly'];

/** Folds plurals and common endings so "retire", "retiring", and "retirement" meet. */
function stem(w: string): string {
  if (w.length < 4 || /\d/.test(w)) return w;
  if (w.endsWith('ies') && w.length > 4) w = `${w.slice(0, -3)}y`;
  else if (/(ss|x|ch|sh|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  for (const end of SUFFIXES)
    if (w.endsWith(end) && w.length - end.length >= 4) {
      w = w.slice(0, -end.length);
      if (/([b-df-hj-np-tv-z])\1$/.test(w) && !/(ll|ss)$/.test(w)) w = w.slice(0, -1);
      break;
    }
  if (w.length > 4 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

const split = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export const words = (text: string) => split(text).map(stem);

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
  ['ip', 'ipv4', 'cidr', 'subnet'],
  ['house', 'home'],
  ['car', 'vehicle', 'auto'],
  ['salary', 'wage', 'pay', 'paycheck'],
  ['gas', 'fuel', 'gasoline', 'petrol'],
  ['km', 'kilometer', 'kilometre'],
  ['kg', 'kilogram', 'kilo'],
  ['lb', 'lbs', 'pound'],
  ['cm', 'centimeter', 'centimetre'],
  ['mm', 'millimeter', 'millimetre'],
  ['ft', 'foot', 'feet'],
  ['mi', 'mile'],
  ['oz', 'ounce'],
  ['l', 'liter', 'litre'],
  ['ml', 'milliliter', 'millilitre'],
  ['gal', 'gallon'],
  ['meter', 'metre'],
  ['color', 'colour'],
  ['odds', 'probability', 'chance'],
  ['speed', 'fast'],
  ['yearly', 'annual', 'annually'],
].map((g) => [...new Set(g.map(stem))]);
const ALIKE = new Map<string, string[]>();
for (const g of SAME)
  for (const w of g) ALIKE.set(w, [...(ALIKE.get(w) ?? []), ...g.filter((x) => x !== w)]);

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

const meaningful = (ws: string[]) => ws.filter((w) => !STOP.has(w)).map(stem);

interface Indexed {
  e: Entry;
  title: string;
  /** Title and tags without filler words. */
  phrases: string[];
  size: number;
}

export interface Search {
  /** Best matches first. An empty query returns everything in catalog order. */
  find(query: string, category?: string): Entry[];
  related(id: string, count?: number): Entry[];
}

const byTitle = (a: Entry, b: Entry) => a.title.localeCompare(b.title, 'en');

export function createSearch(entries: Entry[]): Search {
  /** For each word, the weight it has in each entry. */
  const postings = new Map<string, Map<number, number>>();
  const index: Indexed[] = entries.map((e, i) => {
    const put = (text: string, weight: number, again = 0.2) => {
      for (const w of new Set(words(text))) {
        let p = postings.get(w);
        if (!p) {
          p = new Map();
          postings.set(w, p);
        }
        const had = p.get(i);
        // A word in several fields counts a little more.
        p.set(i, had === undefined ? weight : had + weight * again);
      }
    };
    put(`${e.title} ${e.id}`, 10);
    // Authors tend to list the closest names first.
    for (const [n, t] of e.tags.entries()) put(t, 7 - Math.min(n, 6) * 0.4, 0.1);
    put(e.summary, 3);
    put(categoryOf(e.category)?.title ?? e.category, 2);
    put(e.terms, 1.5);
    return {
      e,
      title: words(e.title).join(' '),
      phrases: [e.title, ...e.tags].map((t) => meaningful(split(t)).join(' ')),
      size: new Set(meaningful(split(e.title))).size || 1,
    };
  });
  const vocab = [...postings.keys()];
  const rarity = (n: number) => 0.4 + Math.log(1 + entries.length / (1 + n)) / 3;

  /** Scores of every entry for one query word. */
  const match = (raw: string, typing: boolean) => {
    const w = stem(raw);
    const out = new Map<number, number>();
    const add = (t: string, m: number) => {
      const p = postings.get(t);
      if (!p) return;
      for (const [i, weight] of p) if (m * weight > (out.get(i) ?? 0)) out.set(i, m * weight);
    };
    add(w, 1);
    const known = postings.has(w);
    for (const t of ALIKE.get(w) ?? []) add(t, known ? 0.5 : 0.8);
    for (const t of vocab) {
      if (t === w) continue;
      if (t.startsWith(raw) || t.startsWith(w)) {
        if (typing) add(t, known ? 0.6 : 0.8);
        else if (!known || raw.length >= 4) add(t, 0.5);
      } else if (!known && near(w, t)) add(t, 0.5);
    }
    return out;
  };

  return {
    find(query, category) {
      const inPool = (i: number) => !category || entries[i].category === category;
      const all = split(query.slice(0, 200));
      if (!all.length) return entries.filter((_, i) => inPool(i));
      let kept = all.filter((w) => !STOP.has(w));
      // Bare numbers in a question ("a 10 gb file") rarely name a formula.
      if (kept.length > 1) {
        const named = kept.filter((w) => !/^\d+$/.test(w) || postings.has(w));
        if (named.length) kept = named;
      }
      const q = [...new Set(kept.length ? kept : all)].slice(0, 12);
      const whole = all.map(stem).join(' ');
      const phrase = meaningful(all).join(' ');
      const typing = q.length <= 2;

      const hits = new Map<number, { s: number; cover: number; n: number }>();
      let total = 0;
      for (const raw of q) {
        const m = match(raw, typing);
        const exact = postings.get(stem(raw))?.size ?? m.size;
        const r =
          rarity(exact) *
          (WEAK.has(raw) && q.length > 1 ? 0.4 : 1) *
          (/^\d+$/.test(raw) && q.length > 1 ? 0.3 : 1);
        total += r;
        for (const [i, v] of m) {
          if (!inPool(i)) continue;
          const h = hits.get(i) ?? { s: 0, cover: 0, n: 0 };
          h.s += v * r;
          h.cover += r;
          h.n++;
          hits.set(i, h);
        }
      }
      const scored: { e: Entry; s: number; n: number }[] = [];
      for (const [i, h] of hits) {
        const ix = index[i];
        let s = h.s * (h.cover / total) ** 1.5;
        const at = phrase ? ix.phrases.indexOf(phrase) : -1;
        if (ix.title === whole) s *= 4;
        else if (at === 0) s *= 2.5;
        else if (at > 0) s *= at === 1 ? 2 : at <= 3 ? 1.6 : 1.4;
        else if (ix.title.startsWith(whole)) s *= 1.5;
        else if (ix.title.includes(whole)) s *= 1.25;
        else if (q.length > 1) {
          // A whole tag inside the question, such as "rent or buy".
          const inside = ix.phrases.findIndex(
            (p) => p.includes(' ') && ` ${phrase} `.includes(` ${p} `),
          );
          if (inside >= 0) s *= inside === 0 ? 1.5 : 1.3;
        }
        scored.push({ e: ix.e, s: s / (1 + 0.04 * ix.size), n: h.n });
      }
      scored.sort((a, b) => b.s - a.s || byTitle(a.e, b.e));
      // Matches far behind the best only add noise, more so partial ones beside a full match.
      const full = scored.some((h) => h.n === q.length);
      const best = scored[0]?.s ?? 0;
      return scored
        .filter((h) => h.s >= best * (h.n === q.length ? 0.08 : full ? 0.4 : 0.12))
        .map((h) => h.e);
    },
    related(id, count = 4) {
      const me = entries.find((e) => e.id === id);
      if (!me) return [];
      const tags = new Set(me.tags.map((t) => t.toLowerCase()));
      const mine = new Set(meaningful(split(me.title)));
      return entries
        .filter((e) => e.id !== id)
        .map((e) => ({
          e,
          s:
            e.tags.filter((t) => tags.has(t.toLowerCase())).length * 2 +
            [...new Set(meaningful(split(e.title)))].filter((w) => mine.has(w)).length +
            (e.category === me.category ? 1.5 : 0),
        }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s || byTitle(a.e, b.e))
        .slice(0, count)
        .map((x) => x.e);
    },
  };
}

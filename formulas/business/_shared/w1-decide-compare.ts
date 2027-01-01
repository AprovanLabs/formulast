import { check, f } from 'formulast';
import { inCurrency } from 'formulast/lib/money';

export const money = (label: string, help?: string) =>
  f.money({ label, help, follows: inCurrency() });

export const cost = (label: string, max: number, o: { help?: string; min?: number } = {}) =>
  f.money({ label, help: o.help, min: o.min ?? 0, max, default: 0, follows: inCurrency() });

export const keyOf = (s: string) => s.trim().toLowerCase();

/** Trimmed, distinct names and their positions. */
export function distinct(list: string[], what: string, field: string) {
  const index = new Map<string, number>();
  const names = list.map((raw, i) => {
    const n = raw.trim();
    check(n, `Give ${what} ${i + 1} a name.`, field);
    check(!index.has(keyOf(n)), `The name "${n}" is used twice. Give each ${what} its own.`, field);
    index.set(keyOf(n), i);
    return n;
  });
  return { names, index };
}

export function winnerText(names: string[], what: string) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return `Tie: ${names[0]} and ${names[1]}`;
  return `Tie among ${names.length} ${what}`;
}

/** Positions from cheapest to dearest. Near ties keep input order and share a rank. */
export function cheapestFirst(costs: number[], eps: number) {
  const order = costs.map((_, i) => i).sort((a, b) => costs[a] - costs[b] || a - b);
  const out: { i: number; rank: number }[] = [];
  for (let a = 0; a < order.length; ) {
    let b = a + 1;
    while (b < order.length && costs[order[b]] - costs[order[a]] <= eps) b++;
    for (const i of order.slice(a, b).sort((x, y) => x - y)) out.push({ i, rank: a + 1 });
    a = b;
  }
  return out;
}

// Charts draw at most four fixed series, so lines are named by rank.
export const LINES = ['Cheapest', '2nd cheapest', '3rd cheapest', '4th cheapest'];
export const lineColumns = {
  line1: f.optional(money(LINES[0])),
  line2: f.optional(money(LINES[1])),
  line3: f.optional(money(LINES[2])),
  line4: f.optional(money(LINES[3])),
};
export const lineKeys = ['line1', 'line2', 'line3', 'line4'];
export const lineRow = (v: (number | undefined)[]) => ({
  line1: v[0] ?? null,
  line2: v[1] ?? null,
  line3: v[2] ?? null,
  line4: v[3] ?? null,
});
export const legend = (names: string[]) =>
  names
    .slice(0, 4)
    .map((n, i) => `${LINES[i]}: ${n}`)
    .join('; ') + (names.length > 4 ? `. ${names.length - 4} more not charted.` : '');

export const short = (x: number) => Number(x.toPrecision(12));

import { check, f, round } from 'formulast';
import { inCurrency } from 'formulast/lib/money';

type Extra = { help?: string; default?: number; advanced?: boolean; min?: number; max?: number };

/** A money input shown in the chosen currency. */
export const amount = (label: string, o: Extra = {}) =>
  f.money({ label, min: 0, max: 1e9, ...o, follows: inCurrency() });

/** A money output shown in the chosen currency. */
export const money = (label: string, o: { help?: string; decimals?: number } = {}) =>
  f.money({ label, ...o, follows: inCurrency() });

/** Whole cents, so sums of amounts stay exact. */
export const cents = (v: number) => Math.round(round(v, 2) * 100);

/** Checks that every row has its own name and returns the trimmed names. */
export function names(rows: readonly string[], field: string, what: string): string[] {
  const seen = new Set<string>();
  return rows.map((raw, i) => {
    const name = raw.trim();
    check(name, `Give ${what} ${i + 1} a name.`, field);
    const k = name.toLowerCase();
    check(!seen.has(k), `"${name}" is listed twice. Give each ${what} its own name.`, field);
    seen.add(k);
    return name;
  });
}

/** Refuses dates far outside everyday planning. */
export function inRange(date: string, field: string) {
  check(date >= '1900-01-01' && date <= '2199-12-31', 'Use dates between 1900 and 2199.', field);
}

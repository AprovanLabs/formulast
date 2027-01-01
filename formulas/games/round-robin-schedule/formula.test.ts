import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it.each([2, 3, 6, 7, 10, 20])('pairs everyone once with %i teams', (n) => {
  const teams = Array.from({ length: n }, (_, i) => `T${i}`);
  const { schedule } = run(formula, { teams }) as any;
  const pairs = new Set<string>();
  const seen = new Set<string>();
  const balance: Record<string, number> = {};
  for (const g of schedule) {
    for (const t of [g.home, g.away]) {
      if (t === '(bye)') continue;
      expect(seen.has(`${g.round}${t}`)).toBe(false);
      seen.add(`${g.round}${t}`);
    }
    if (g.away === '(bye)') continue;
    pairs.add([g.home, g.away].sort().join());
    balance[g.home] = (balance[g.home] ?? 0) + 1;
    balance[g.away] = (balance[g.away] ?? 0) - 1;
  }
  expect(pairs.size).toBe((n * (n - 1)) / 2);
  for (const t of teams) expect(Math.abs(balance[t] ?? 0)).toBeLessThanOrEqual(3);
});

it('refuses blank names', () => expect(refusal(formula, { teams: ['A', ' '] })).toBeTruthy());

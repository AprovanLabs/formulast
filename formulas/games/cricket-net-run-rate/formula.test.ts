import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const matches: Record<string, number | boolean>[] = [
  { scored: 180, faced: 20, conceded: 165, bowled: 20 },
  { scored: 142, faced: 19.2, allOut: true, conceded: 143, bowled: 17.3 },
];
const notation = (n: number) => Math.floor(n / 6) + (n % 6) / 10;
const overall = (extra: Record<string, number>) =>
  run(formula, { matches: [...matches, extra] }).current;

it('finds the slowest chase that still reaches the target', () => {
  for (const goal of [-0.5, 0, 0.3, 1, 2.5]) {
    const r = run(formula, { mode: 'chase', matches, firstInnings: 160, goal });
    const at = (n: number) =>
      overall({ scored: 161, faced: notation(n), conceded: 160, bowled: 20 });
    expect(at(r.chaseBalls)).toBeCloseTo(r.after, 10);
    expect(at(r.chaseBalls)).toBeGreaterThanOrEqual(goal - 1e-9);
    if (r.chaseBalls < 120) expect(at(r.chaseBalls + 1)).toBeLessThan(goal);
  }
});

it('finds the most runs that can be conceded', () => {
  for (const goal of [-0.5, 0, 0.3, 1, 2.5]) {
    const r = run(formula, { mode: 'defend', matches, firstInnings: 200, goal });
    const at = (c: number) => overall({ scored: 200, faced: 20, conceded: c, bowled: 20 });
    expect(at(r.maxConceded)).toBeCloseTo(r.after, 10);
    expect(at(r.maxConceded)).toBeGreaterThanOrEqual(goal - 1e-9);
    if (r.maxConceded < 199) expect(at(r.maxConceded + 1)).toBeLessThan(goal);
  }
});

it('handles exact targets, unreachable ones, and per-match quotas', () => {
  expect(run(formula, { mode: 'chase', firstInnings: 120, goal: 6 }).chaseBalls).toBe(60);
  const far = run(formula, { mode: 'defend', firstInnings: 100, goal: 10 });
  expect(far.plan).toContain('Out of reach');
  expect(far.maxConceded).toBeNull();
  const short = { scored: 80, faced: 8, allOut: true, conceded: 90, bowled: 10, matchQuota: 10 };
  expect(run(formula, { matches: [short] }).current).toBeCloseTo(-1, 10);
  expect(refusal(formula, { matches: [{ ...short, bowled: 11 }] })).toContain('quota');
});

import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const E24 = [
  10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91,
];
const coarse = (n: number) => E24.filter((_, i) => i % (24 / n) === 0).map((v) => v / 10);
const fine = (n: number) =>
  Array.from(
    { length: n },
    (_, i) => (n === 192 && i === 185 ? 920 : Math.round(100 * 10 ** (i / n))) / 100,
  );

const CASES: [string, number[], number][] = [
  ['e3', coarse(3), 150],
  ['e6', coarse(6), 150],
  ['e12', coarse(12), 100],
  ['e24', coarse(24), 60],
  ['e48', fine(48), 15],
  ['e96', fine(96), 6],
  ['e192', fine(192), 3],
];

/** Smallest relative error over every allowed pair in a wide window around the target. */
function exhaustive(m: number[], target: number, ratio: number, modes: boolean[]) {
  const vals: number[] = [];
  for (let d = -4; d <= 5; d++)
    for (const x of m) {
      const v = x * 10 ** d;
      if (v > target / (4 * (ratio + 1)) && v < target * 4 * (ratio + 1)) vals.push(v);
    }
  let best = Number.POSITIVE_INFINITY;
  for (const adds of modes)
    for (let j = 0; j < vals.length; j++) {
      const b = vals[j];
      if (adds ? b > 3 * target || b < target / 6 : b < target / 3 || b > 3 * target * (ratio + 1))
        continue;
      for (let i = j; i >= 0 && b / vals[i] <= ratio * (1 + 1e-9); i--) {
        const a = vals[i];
        const total = adds ? a + b : (a * b) / (a + b);
        best = Math.min(best, Math.abs(total - target) / target);
      }
    }
  return best;
}

it.each(CASES)('finds the closest %s pair', (series, m, count) => {
  const rand = seeded(count + m.length);
  for (let c = 0; c < count * 3; c++) {
    const target = 10 ** (rand() * 2);
    const ratio = [1, 1.5, 3, 10, 10, 100][Math.floor(rand() * 6)];
    const wiring = (['both', 'series', 'parallel'] as const)[Math.floor(rand() * 3)];
    const cap = c % 4 === 1;
    const modes = (wiring === 'both' ? [false, true] : [wiring === 'parallel']).map(
      (p) => p === cap,
    );
    const r = run(formula, { part: cap ? 'uf' : 'ohm', target, series, wiring, ratio });
    expect(r.second / r.first).toBeLessThanOrEqual(ratio * (1 + 1e-9));
    const err = Math.abs(r.combined - target) / target;
    expect(err).toBeLessThanOrEqual(exhaustive(m, target, ratio, modes) + 2e-10);
  }
});

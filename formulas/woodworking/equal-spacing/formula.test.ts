import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('uses the fewest pieces that respect the gap', () => {
  for (const ends of ['full', 'half', 'flush'])
    for (const length of [20, 33.3, 60, 97.25]) {
      const o = run(formula, { length, width: 1.5, maxGap: 3.5, ends });
      expect(o.gap).toBeLessThanOrEqual(3.5 + 1e-9);
      const fewer = run(formula, { length, width: 1.5, by: 'count', count: o.pieces - 1, ends });
      expect(fewer.gap).toBeGreaterThan(3.5);
      const last = o.marks[o.pieces - 1].start + 1.5;
      expect(length - last).toBeCloseTo(o.marks[0].start, 9);
    }
});

it('ignores floating-point dust', () => {
  // Ten pieces of 0.3 with gaps of 0.1 fill exactly 4.1.
  expect(run(formula, { length: 4.1, width: 0.3, maxGap: 0.1 }).pieces).toBe(10);
});

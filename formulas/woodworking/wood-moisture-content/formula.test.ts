import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

// Wood Handbook Table 4–2 at 10, 30, 50, 70, and 90% relative humidity.
const TABLE: [number, number[]][] = [
  [30, [2.6, 6.3, 9.5, 13.5, 21.0]],
  [70, [2.5, 6.2, 9.2, 13.1, 20.5]],
  [100, [2.3, 5.8, 8.7, 12.3, 19.5]],
  [150, [1.8, 4.8, 7.4, 10.6, 17.2]],
  [210, [1.0, 3.2, 5.4, 8.3, 14.0]],
];

it('reproduces the Wood Handbook table', () => {
  for (const [temperature, row] of TABLE)
    row.forEach((want, j) => {
      const got = run(formula, { method: 'climate', temperature, humidity: 10 + 20 * j });
      expect(Math.abs(got.moisture - want)).toBeLessThan(0.07);
    });
});

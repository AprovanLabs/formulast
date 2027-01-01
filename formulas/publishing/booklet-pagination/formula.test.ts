import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('places every page once', () => {
  for (const pages of [1, 4, 7, 33, 100]) {
    const order = String(run(formula, { pages }).order).split(',');
    const seen = order.filter((p) => p !== 'blank').map(Number);
    expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: pages }, (_, n) => n + 1));
  }
});

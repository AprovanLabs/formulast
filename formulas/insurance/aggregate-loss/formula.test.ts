import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const near = (x: number, want: number) => expect(Math.abs(x / want - 1)).toBeLessThan(0.005);

// Reference values from convolution on a 2^21-point grid.
it('stays accurate for heavy-tailed claims in larger portfolios', () => {
  const r = run(formula, { freq: 500, mean: 1000, shape: 'lognormal', cv: 3, disp: 3 });
  near(r.var, 720087);
  near(r.tvar, 794132);
  near(r.levels[2].loss, 492632);
  near(run(formula, { freq: 101, mean: 1000, shape: 'lognormal', cv: 4, level: 99.5 }).var, 281984);
});

import { formatValue } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import { fromEdge, precise } from '../_shared/common';
import formula from './formula';

const shown = (inputs: Record<string, number>) => {
  const o = run(formula, inputs);
  const keys = ['rateA', 'rateB', 'difference'];
  const sizes = [fromEdge(o.rateA), fromEdge(o.rateB), (o.upper - o.lower) / 2];
  const s = precise(formula.spec, o, [{ keys, sizes }]).spec.outputs;
  return keys.map((k) => formatValue(s[k], o[k]));
};

it('keeps rare conversion rates apart', () => {
  const [a, b, d] = shown({
    visitorsA: 1e7,
    conversionsA: 2000,
    visitorsB: 1e7,
    conversionsB: 2300,
  });
  expect(a).toMatch(/^0\.020*%$/);
  expect(b).toMatch(/^0\.0230*%$/);
  expect(d).toMatch(/^0\.0030* pts$/);
});

it('leaves ordinary rates at two decimals', () => {
  expect(shown({ visitorsA: 5000, conversionsA: 250, visitorsB: 5000, conversionsB: 310 })).toEqual(
    ['5.00%', '6.20%', '1.20 pts'],
  );
});

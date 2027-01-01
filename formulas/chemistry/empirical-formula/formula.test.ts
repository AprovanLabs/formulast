import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const sub = (n: number) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);

it('uses the molar mass to rule out a simpler ratio that does not fit it', () => {
  const r = run(formula, {
    parts: [
      { element: 'C', amount: 84.52 },
      { element: 'H', amount: 15.48 },
    ],
    molarMass: 156.3,
  });
  expect(r.molecular).toBe('C₁₁H₂₄');
  expect(r.multiple).toBe(1);
});

it('recovers straight-chain hydrocarbons from rounded compositions', () => {
  for (let c = 2; c <= 24; c++) {
    const h = 2 * c + 2;
    const mass = c * 12.011 + h * 1.008;
    const pct = (m: number) => Math.round((10000 * m) / mass) / 100;
    const r = run(formula, {
      parts: [
        { element: 'C', amount: pct(c * 12.011) },
        { element: 'H', amount: pct(h * 1.008) },
      ],
      molarMass: Math.round(mass * 10) / 10,
    });
    expect(r.molecular).toBe(`C${sub(c)}H${sub(h)}`);
  }
});

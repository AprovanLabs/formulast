import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const near = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1e-9, Math.abs(b)));
const base = { founders: [{ name: 'F', shares: 9e6 }], preMoney: 12e6, investment: 4e6 };

it('matches an independent root-finding solution closely', () => {
  near(run(formula, formula.spec.examples[0].inputs as any).price, 5.517452632837249);
  near(run(formula, formula.spec.examples[1].inputs as any).price, 0.7854887543252594);
  near(run(formula, formula.spec.examples[3].inputs as any).founderShare, 62.8448275862069);
});

it('satisfies the defining equations on many random rounds', () => {
  let s = 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let n = 0; n < 60; n++) {
    const unissued = rnd() * 2e6;
    const safes = [0, 1, 2].map(() => ({
      amount: 1e5 + rnd() * 1e6,
      cap: rnd() < 0.3 ? 0 : 5e6 + rnd() * 2e7,
      discount: Math.floor(rnd() * 30),
    }));
    const poolTarget = 5 + rnd() * 20;
    const o = run(formula, { ...base, unissued, safes, poolTarget });
    const E = 9e6 + unissued;
    const C = E + o.conversions.reduce((t: number, c: any) => t + c.count, 0);
    const A = o.rounds[0].topUp;
    near(o.price, 12e6 / (C + A));
    near(o.totalShares, (C + A) * (16 / 12));
    if (A > 0) near((unissued + A) / o.totalShares, poolTarget / 100);
    safes.forEach((x, k) => {
      const d = o.price * (1 - x.discount / 100);
      near(o.conversions[k].at, x.cap ? Math.min(d, x.cap / C) : d);
    });
  }
});

it('adds nothing when the pool is already large enough', () => {
  const o = run(formula, { ...base, unissued: 3e6, poolTarget: 10 });
  expect(o.rounds[0].topUp).toBe(0);
  near(o.price, 1);
});

it('is scale invariant and folds many rounds in the chart', () => {
  const later = Array.from({ length: 8 }, () => ({ preMoney: 3e7, investment: 1e7, pool: 10 }));
  const a = run(formula, { ...base, later, safes: [{ amount: 5e5, cap: 8e6 }] });
  expect(a.groups.columns.length).toBeLessThanOrEqual(8);
  const k = 0.001;
  const b = run(formula, {
    founders: [{ name: 'F', shares: 9e3 }],
    preMoney: 12e6 * k,
    investment: 4e6 * k,
    later: later.map((r) => ({ ...r, preMoney: r.preMoney * k, investment: r.investment * k })),
    safes: [{ amount: 500, cap: 8000 }],
  });
  near(a.founderShare, b.founderShare);
});

it('accepts odd names and refuses duplicates and impossible rounds', () => {
  const o = run(formula, {
    ...base,
    founders: [
      { name: '__proto__', shares: 100 },
      { name: 'constructor', shares: 100 },
    ],
  });
  expect(o.capTable[0].holder).toBe('__proto__');
  expect(
    refusal(formula, {
      ...base,
      founders: [
        { name: 'A', shares: 1 },
        { name: 'a ', shares: 1 },
      ],
    }),
  ).toContain('Two founders');
  expect(
    refusal(formula, { ...base, later: [{ name: 'seed', preMoney: 1, investment: 1 }] }),
  ).toContain('Two rounds');
  expect(refusal(formula, { ...base, preMoney: 1e6, investment: 1e7, poolTarget: 30 })).toContain(
    'too little',
  );
  expect(
    refusal(formula, {
      ...base,
      preMoney: 1e6,
      investment: 1e7,
      poolTarget: 30,
      safes: [{ amount: 10, cap: 1e6 }],
    }),
  ).toContain('too little');
});

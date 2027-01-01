import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

type T = { plan: string; upTo: number | null; unitPrice: number; model: string };
type P = { plan: string; baseFee: number; included: number; unitPrice: number; cap: number | null };

const tiers = (plan: string, model: string): T[] => [
  { plan, upTo: 5, unitPrice: 7, model },
  { plan, upTo: 10, unitPrice: 6.5, model },
  { plan, upTo: null, unitPrice: 6, model },
];

/** Independent bill, one unit at a time. */
function naive(p: P, all: T[], x: number) {
  const ts = all.filter((t) => t.plan === p.plan);
  const q = Math.max(0, x - p.included);
  const at = (u: number) => ts.find((t) => t.upTo === null || u <= t.upTo)!.unitPrice;
  let c = p.baseFee;
  if (!ts.length) c += q * p.unitPrice;
  else if (ts[0].model === 'volume') c += q ? q * at(q) : 0;
  else for (let u = 1; u <= q; u++) c += at(u);
  return p.cap === null ? c : Math.min(c, p.cap);
}

describe('pricing plan comparison', () => {
  it('matches Stripe’s published tier examples', () => {
    const plans = [{ plan: 'G' }, { plan: 'V' }];
    const ts = [...tiers('G', 'graduated'), ...tiers('V', 'volume')].reverse();
    for (const [usage, v, g] of [
      [1, 7, 7],
      [5, 35, 35],
      [6, 39, 41.5],
      [20, 120, 127.5],
      [25, 150, 157.5],
    ]) {
      const out = run(formula, { usage, plans, tiers: ts });
      const by = Object.fromEntries(out.comparison.map((c: any) => [c.plan, c.cost]));
      expect(by).toEqual({ G: g, V: v });
    }
  });

  it('agrees with brute force at every usage level', () => {
    const rnd = seeded(11);
    const int = (n: number) => Math.floor(rnd() * n);
    for (let t = 0; t < 40; t++) {
      const plans: P[] = [];
      const ts: T[] = [];
      for (let i = 0; i < 3; i++) {
        const plan = `p${i}`;
        const tiered = rnd() < 0.6;
        plans.push({
          plan,
          baseFee: int(30),
          included: rnd() < 0.5 ? 0 : int(30),
          unitPrice: tiered ? 0 : [0.5, 1, 1.25, 2][int(4)],
          cap: rnd() < 0.3 ? 20 + int(100) : null,
        });
        if (tiered) {
          const model = rnd() < 0.5 ? 'volume' : 'graduated';
          ts.push({ plan, upTo: 10 + int(30), unitPrice: 2, model });
          ts.push({ plan, upTo: 50 + int(50), unitPrice: [0.5, 1, 3][int(3)], model });
          ts.push({ plan, upTo: null, unitPrice: [0.25, 1, 1.5][int(3)], model });
        }
      }
      const out = run(formula, { usage: 50, plans, tiers: ts, rangeTo: 200 });
      for (const r of out.ranges)
        for (let x = r.from; x <= r.to; x++) {
          const c = plans.map((p) => naive(p, ts, x));
          const m = Math.min(...c);
          expect(r.plan).toBe(
            plans
              .filter((_, i) => c[i] - m < 1e-8)
              .map((p) => p.plan)
              .join(' or '),
          );
        }
    }
  });

  it('handles zero usage, usage outside the range, and huge ranges', () => {
    const plans = [
      { plan: 'A', baseFee: 0, unitPrice: 0.001 },
      { plan: 'B', baseFee: 500000, unitPrice: 0.0005 },
    ];
    const z = run(formula, { usage: 0, plans });
    expect(z.ranges[z.ranges.length - 1].to).toBe(100);
    expect(z.comparison[0].perUnit).toBeNull();
    const big = run(formula, { usage: 5, plans, rangeFrom: 10, rangeTo: 2e9 });
    expect(big.holds).toBeNull();
    expect(big.ranges.map((r: any) => [r.from, r.to])).toEqual([
      [10, 999999999],
      [1000000000, 1000000000],
      [1000000001, 2000000000],
    ]);
  });

  it('refuses inconsistent tiers', () => {
    const plans = [{ plan: 'A' }, { plan: 'B' }];
    const t = (upTo: number | null, model = 'graduated') => ({
      plan: 'A',
      upTo,
      unitPrice: 1,
      model,
    });
    const no = (ts: T[]) => refusal(formula, { usage: 1, plans, tiers: ts });
    expect(no([t(5), t(null, 'volume')])).toContain('same tier type');
    expect(no([t(5), t(5), t(null)])).toContain('two tiers');
    expect(no([t(null), t(null)])).toContain('Only the last');
    expect(
      refusal(formula, {
        usage: 1,
        plans: [{ plan: 'A', unitPrice: 2 }, { plan: 'B' }],
        tiers: [t(null)],
      }),
    ).toContain('both');
    expect(refusal(formula, { usage: 1, plans, rangeFrom: 10, rangeTo: 10 })).toContain(
      'above its start',
    );
    expect(
      refusal(formula, { usage: 1, plans, tiers: [{ plan: 'constructor', unitPrice: 1 }] }),
    ).toContain('not one of');
  });
});

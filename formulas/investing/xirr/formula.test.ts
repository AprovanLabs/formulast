import { addDays, seeded } from 'formulast';
import { run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

describe('xirr', () => {
  it('recovers the rate that built the flows', () => {
    const rnd = seeded(5);
    for (let k = 0; k < 100; k++) {
      const r = -0.8 + rnd() * 3;
      const span = 100 + Math.floor(rnd() * 7000);
      let owed = 0;
      const flows: { date: string; amount: number }[] = [];
      for (let i = 0; i < 6; i++) {
        const d = i ? Math.floor(rnd() * span) : 0;
        const paid = 100 + rnd() * 1000;
        owed += paid * (1 + r) ** ((span - d) / 365);
        flows.push({ date: addDays('2000-01-01', d), amount: -paid });
      }
      flows.push({ date: addDays('2000-01-01', span), amount: owed });
      const o = run(formula, { flows: flows.reverse(), discount: 10 });
      expect(o.xirr).toBeCloseTo(r * 100, 6);
    }
  });

  it('finds two close break-even rates', () => {
    const flows = [
      { date: '2025-01-01', amount: -10000 },
      { date: '2026-01-01', amount: 23500 },
      { date: '2027-01-01', amount: -13800 },
    ];
    const o = run(formula, { flows });
    expect(o.xirr).toBeCloseTo(15, 6);
    expect(o.others).toHaveLength(1);
    expect(o.others[0]).toBeCloseTo(20, 6);
  });

  it('finds pairs of rates across the range', () => {
    const rnd = seeded(21);
    for (let k = 0; k < 200; k++) {
      const r1 = -0.5 + rnd() * 2;
      const r2 = r1 + 0.005 + rnd() * 0.06;
      const flows = [-1000, 1000 * (2 + r1 + r2), -1000 * (1 + r1) * (1 + r2)].map((amount, i) => ({
        date: addDays('2020-01-01', 365 * i),
        amount,
      }));
      const o = run(formula, { flows });
      const got = [o.xirr, ...o.others].sort((x, y) => x - y);
      expect(got).toHaveLength(2);
      expect(got[0]).toBeCloseTo(r1 * 100, 4);
      expect(got[1]).toBeCloseTo(r2 * 100, 4);
    }
  });

  it('ignores rounding residue from flows that cancel on one day', () => {
    const flows = [
      { date: '2010-01-01', amount: -1000 },
      { date: '2011-01-01', amount: 1100 },
      { date: '2024-01-01', amount: 473.28 },
      { date: '2024-01-01', amount: 719.11 },
      { date: '2024-01-01', amount: -1192.39 },
    ];
    const o = run(formula, { flows });
    expect(o.xirr).toBeCloseTo(10, 6);
    expect(o.others).toEqual([]);
    expect(o.note).toBe(null);
  });

  it('gives zero XNPV at the break-even rate', () => {
    const flows = [
      { date: '2025-01-01', amount: -1000 },
      { date: '2026-01-01', amount: 1080 },
    ];
    const o = run(formula, { flows, discount: 8 });
    expect(o.xirr).toBeCloseTo(8, 8);
    expect(o.xnpv).toBeCloseTo(0, 6);
  });
});

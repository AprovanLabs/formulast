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

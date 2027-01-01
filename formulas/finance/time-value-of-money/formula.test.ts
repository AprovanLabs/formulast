import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const cases = [
  { rate: 6, periods: 360, payment: -1500, present: 200000, frequency: 'monthly', timing: 'end' },
  { rate: 4, periods: 20, payment: -2000, present: -5000, frequency: 'annually', timing: 'start' },
  { rate: -2, periods: 40, payment: 100, present: -9000, frequency: 'quarterly', timing: 'end' },
  { rate: 0, periods: 12, payment: -100, present: 1500, frequency: 'monthly', timing: 'end' },
];

it('recovers each input from the other four', () => {
  for (const c of cases) {
    const future = run(formula, c).outFuture;
    const all: Record<string, any> = { ...c, future };
    const names: Record<string, string> = {
      rate: 'outRate',
      periods: 'outPeriods',
      payment: 'outPayment',
      present: 'outPresent',
    };
    for (const [k, o] of Object.entries(names)) {
      const got = run(formula, { ...all, [k]: null })[o];
      expect(got).toBeCloseTo(all[k], 5);
    }
  }
});

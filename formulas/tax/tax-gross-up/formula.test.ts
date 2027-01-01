import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('nets the target below, at, and above a cap', () => {
  for (const net of [100, 5000, 6235, 7000, 90000]) {
    const r = run(formula, {
      net,
      income: 22,
      local: 8,
      payroll: 1.45,
      capped: true,
      room: 10000,
      fixed: 50,
    });
    const tax = r.gross * 0.3145 + Math.min(r.gross, 10000) * 0.062;
    expect(r.gross - tax - 50).toBeCloseTo(net, 6);
  }
});

it('equals the flat method while under the cap', () => {
  const a = run(formula, { net: 3000, income: 22, payroll: 7.65 });
  const b = run(formula, { net: 3000, income: 22, payroll: 1.45, capped: true, room: 100000 });
  expect(b.gross).toBeCloseTo(a.gross, 8);
});

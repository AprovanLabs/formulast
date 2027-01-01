import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('sits exactly at maintenance on the call price', () => {
  for (const side of ['long', 'short']) {
    const base = { side, shares: 300, entry: 64, initial: 55, maintenance: 35 };
    const { callPrice } = run(formula, base);
    const o = run(formula, { ...base, current: callPrice });
    expect(o.ratio).toBeCloseTo(35, 9);
    expect(o.deposit).toBe(0);
  }
});

it('restores the account by closing part of it', () => {
  const long = run(formula, { shares: 100, entry: 100, current: 60, maintenance: 30 });
  const left = long.value - long.close;
  expect(long.equity / left).toBeCloseTo(0.3, 10);
  const s = run(formula, { side: 'short', shares: 100, entry: 100, current: 130, maintenance: 30 });
  expect(s.equity / (s.value - s.close)).toBeCloseTo(0.3, 10);
});

it('restores the account with deposited securities', () => {
  const o = run(formula, { shares: 100, entry: 100, current: 60, maintenance: 30 });
  expect((o.equity + o.securities) / (o.value + o.securities)).toBeCloseTo(0.3, 10);
});

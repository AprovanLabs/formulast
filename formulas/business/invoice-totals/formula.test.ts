import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const cents = (x: number) => Math.round(x * 100);

describe('invoice totals', () => {
  it('rounds exact halves as chosen', () => {
    const lines = [{ price: 0.25 }];
    expect(run(formula, { lines, taxRate: 10 }).tax).toBe(0.03);
    expect(run(formula, { lines, taxRate: 10, halves: 'even' }).tax).toBe(0.02);
    expect(run(formula, { lines: [{ price: -0.25 }], taxRate: 10 }).tax).toBe(-0.03);
  });

  it('keeps every breakdown consistent to the cent', () => {
    const rnd = seeded(3);
    for (let k = 0; k < 200; k++) {
      const overall = k % 2 ? Math.round(rnd() * 3000) / 100 : 0;
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 12) }, () => ({
        quantity: Math.ceil(rnd() * 9),
        price: (Math.round(rnd() * 20000) - (overall ? 0 : 5000)) / 100,
        discount: Math.round(rnd() * 20),
        rate: [0, 5, 8.25, 20][Math.floor(rnd() * 4)],
      }));
      const o = run(formula, {
        lines,
        overall,
        included: k % 3 === 0,
        rounding: k % 4 < 2 ? 'rate' : 'line',
      });
      const total = (rows: any[], key: string) => rows.reduce((s, r) => s + cents(r[key]), 0);
      expect(total(o.items, 'gross')).toBe(cents(o.total));
      expect(total(o.items, 'tax')).toBe(cents(o.tax));
      expect(total(o.byRate, 'net')).toBe(cents(o.net));
      expect(total(o.items, 'discount')).toBe(cents(o.discounts));
      const base = k % 3 === 0 ? o.total : o.net;
      expect(cents(o.subtotal) - cents(o.discounts)).toBe(cents(base));
    }
  });
});

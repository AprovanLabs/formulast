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

  it('spreads per-rate rounding when a group holds a credit', () => {
    const lines = [...Array.from({ length: 10 }, () => ({ price: 0.25 })), { price: -0.1 }];
    const o = run(formula, { lines, taxRate: 10, rounding: 'rate' });
    expect(o.tax).toBe(0.24);
    for (const l of o.items.slice(0, 10)) expect([0.02, 0.03]).toContain(l.tax);
    expect(o.items[10].tax).toBe(-0.01);
  });

  it('keeps mixed-sign line tax within a cent of the exact tax', () => {
    const rnd = seeded(8);
    for (let k = 0; k < 100; k++) {
      const included = k % 2 === 0;
      const lines = Array.from({ length: 12 }, () => ({
        price: (Math.round(rnd() * 4000) - 2000) / 100,
      }));
      const o = run(formula, { lines, taxRate: 13, rounding: 'rate', included });
      o.items.forEach((l: any, i: number) => {
        const exact = (cents(lines[i].price) * 13) / (included ? 113 : 100);
        expect(Math.abs(cents(l.tax) - exact)).toBeLessThan(1);
      });
    }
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

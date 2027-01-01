import { describe, expect, it } from 'vitest';
import * as k from './index';

describe('dates', () => {
  it('round-trips day numbers', () => {
    expect(k.dayNumber('1970-01-01')).toBe(0);
    for (let n = -700000; n < 2900000; n += 9973) expect(k.dayNumber(k.fromDayNumber(n))).toBe(n);
  });
  it('handles months and weekdays', () => {
    expect(k.addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(k.addMonths('2027-01-15', -2)).toBe('2026-11-15');
    expect(k.WEEKDAYS[k.weekday('2027-01-01')]).toBe('Friday');
    expect(k.readDay('2027-02-29')).toBeNull();
    expect(k.dayOfYear('2024-12-31')).toBe(366);
  });
});

describe('helpers', () => {
  it('rounds and summarizes', () => {
    expect(k.round(1.005, 2)).toBe(1.01);
    expect(k.round(-2.5)).toBe(-3);
    expect(k.median([3, 1, 2, 4])).toBe(2.5);
    expect(k.lcm(4, 6)).toBe(12);
    expect(k.solve((x) => x * x - 2, 0, 2)).toBeCloseTo(Math.SQRT2, 12);
    expect(k.solve((x) => x + 1, 0, 2)).toBeNull();
    expect(k.seeded(7)()).toBe(k.seeded(7)());
  });
  it('formats values', () => {
    expect(k.formatValue(k.f.money({ label: 'a' }).spec, -1234.5)).toBe('-$1,234.50');
    expect(k.formatValue(k.f.percent({ label: 'a' }).spec, 12.345678)).toBe('12.35%');
    expect(k.formatValue(k.f.number({ label: 'a', unit: 'kg' }).spec, 1500)).toBe('1,500 kg');
    expect(k.formatNumber(2.5e-9)).toBe('2.5e-9');
    expect(k.formatNumber(0.000123456)).toBe('0.00012346');
  });
});

describe('evaluate', () => {
  const fx = k.defineFormula({
    title: 'T',
    summary: '',
    about: '',
    tags: [],
    inputs: {
      a: k.f.number({ label: 'A', min: 0, max: 10 }),
      b: k.f.choice({ label: 'B', options: { x: 'X', y: 'Y' }, default: 'x' }),
      c: k.f.optional(k.f.number({ label: 'C', min: 0, max: 10 })),
    },
    outputs: { r: k.f.number({ label: 'R' }) },
    compute: ({ a, b, c }) => {
      if (a === 7) k.refuse('No sevens.', 'a');
      if (a === 8) throw new Error('boom');
      return { r: (b === 'y' ? 100 : 0) + (c ?? 1) / a };
    },
    examples: [],
  });
  it('fills defaults', () => {
    expect(k.evaluate(fx, { a: 2 })).toEqual({ ok: true, outputs: { r: 0.5 } });
    expect(k.evaluate(fx, { a: 2, b: 'y', c: 4 })).toEqual({ ok: true, outputs: { r: 102 } });
  });
  it('refuses bad input', () => {
    expect(k.evaluate(fx, {})).toMatchObject({ ok: false, field: 'a' });
    expect(k.evaluate(fx, { a: 11 })).toMatchObject({ ok: false, field: 'a' });
    expect(k.evaluate(fx, { a: 1, b: 'toString' })).toMatchObject({ ok: false, field: 'b' });
    expect(k.evaluate(fx, { a: 1, z: 1 })).toMatchObject({ ok: false });
    expect(k.evaluate(fx, { a: 7 })).toEqual({ ok: false, error: 'No sevens.', field: 'a' });
    expect(k.evaluate(fx, { a: 0 })).toMatchObject({ ok: false });
    expect(k.evaluate(fx, { a: 8 })).toMatchObject({ ok: false, fault: true });
  });
});

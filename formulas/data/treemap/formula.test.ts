import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const row = (name: string, amount: number, group: string | null = null) => ({
  name,
  group,
  amount,
});

describe('treemap', () => {
  it('gives one item everything', () => {
    const o = run(formula, { rows: [row('Only', 7)] });
    expect(o.largestShare).toBe(100);
    expect(o.concentration).toBe(10000);
    expect(o.forEighty).toBe(1);
    expect(o.largestGroup).toBeNull();
  });

  it('keeps entered order on ties and counts exactly 80%', () => {
    const o = run(formula, { rows: ['a', 'b', 'c', 'd', 'e'].map((k) => row(k, 2)) });
    expect(o.largest).toBe('a');
    expect(o.forEighty).toBe(4);
    expect(o.concentration).toBeCloseTo(2000);
  });

  it.each([1e-9, 1, 1e12])('is independent of scale %d', (k) => {
    const o = run(formula, { rows: [row('a', 3 * k, 'g'), row('b', k, 'h')] });
    expect(o.total / (4 * k)).toBeCloseTo(1, 12);
    expect(o.concentration).toBeCloseTo(6250, 6);
  });

  it('handles odd names and escapes markup', () => {
    const o = run(formula, {
      rows: [
        row('__proto__', 5, 'constructor'),
        row('<i>', 4, '__proto__'),
        row('__proto__', 1, 'constructor'),
      ],
    });
    expect(o.items[0].value).toBe(6);
    expect(o.groups).toHaveLength(2);
    expect(o.svg).toContain('&lt;i&gt;');
  });

  it('drops zero rows and refuses all zeros', () => {
    expect(run(formula, { rows: [row('a', 0), row('b', 1)] }).items).toHaveLength(1);
    expect(refusal(formula, { rows: [row('a', 0)] })).toContain('above zero');
  });
});

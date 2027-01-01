import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const step = (label: string, change: number | null, subtotal = false) => ({
  label,
  change,
  subtotal,
});

describe('waterfall chart', () => {
  it('clears floating-point dust', () => {
    const o = run(formula, { start: 0.1, changes: [step('a', 0.2), step('b', -0.3)], actual: 0 });
    expect(o.end).toBe(0);
    expect(o.unexplained).toBe(0);
    expect(o.bridge).toHaveLength(4);
  });

  it('crosses zero and omits shares from a negative start', () => {
    const o = run(formula, {
      start: -50,
      changes: [step('a', 80), step('mid', 999, true), step('b', -10)],
    });
    expect(o.bridge.map((b: any) => b.running)).toEqual([-50, 30, 30, 20, 20]);
    expect(o.netShare).toBeNull();
    expect(o.peak).toBe(30);
    expect(o.low).toBe(-50);
  });

  it('names the earlier of tied changes', () => {
    const o = run(formula, {
      start: 10,
      changes: [step('a', 5), step('b', 5), step('c', -2), step('d', -2)],
    });
    expect([o.biggestRise, o.biggestFall]).toEqual(['a', 'c']);
  });

  it('draws all-zero and tiny inputs', () => {
    const o = run(formula, { start: 0, changes: [step('a', 0)] });
    expect(o.end).toBe(0);
    expect(o.biggestRise).toBeNull();
    expect(run(formula, { start: 1e-300, changes: [step('a', 1e12)] }).netShare).toBeNull();
  });

  it('escapes labels and shows the currency', () => {
    const o = run(formula, {
      start: 100,
      currency: 'EUR',
      changes: [step('__proto__', 5), step('<x>', 5)],
    });
    expect(o.svg).toContain('&lt;x&gt;');
    expect(o.svg).toContain('€');
    expect(run(formula, { start: 100, kind: 'plain', changes: [step('a', 5)] }).svg).not.toContain(
      '$',
    );
  });

  it('refuses missing changes', () => {
    expect(refusal(formula, { start: 1, changes: [step('a', null)] })).toContain('needs a change');
    expect(refusal(formula, { start: 1, changes: [step('a', null, true)] })).toContain(
      'at least one',
    );
  });
});

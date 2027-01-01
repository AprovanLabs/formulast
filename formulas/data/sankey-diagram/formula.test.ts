import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const flow = (source: string, target: string, amount: number) => ({ source, target, amount });

describe('sankey diagram', () => {
  it('names the cycle', () => {
    const m = refusal(formula, {
      flows: [flow('In', 'A', 9), flow('A', 'B', 5), flow('B', 'C', 4), flow('C', 'A', 2)],
    });
    expect(m).toContain('cycle: A → B → C → A');
  });

  it('refuses two-way flows and self loops', () => {
    expect(refusal(formula, { flows: [flow('A', 'B', 1), flow('B', 'A', 1)] })).toContain(
      'A → B → A',
    );
    expect(refusal(formula, { flows: [flow('A', ' A ', 1)] })).toContain('itself');
  });

  it('accepts a diamond and skips zero flows', () => {
    const o = run(formula, {
      flows: [
        flow('A', 'B', 3),
        flow('A', 'C', 1),
        flow('B', 'D', 3),
        flow('C', 'D', 1),
        flow('D', 'A', 0),
      ],
    });
    expect(o.total).toBe(4);
    expect(o.stages).toBe(3);
    expect(o.links).toHaveLength(4);
    expect(o.links[0].ofSource).toBeCloseTo(75);
  });

  it('counts extra outflow from a middle node', () => {
    const o = run(formula, { flows: [flow('A', 'B', 10), flow('B', 'C', 15)] });
    expect(o.total).toBe(15);
    expect(o.imbalance).toBe(5);
  });

  it('handles odd names and escapes markup', () => {
    const o = run(formula, {
      flows: [flow('__proto__', 'constructor', 2), flow('constructor', '<b>&', 2)],
      title: '"<script>"',
    });
    expect(o.nodeCount).toBe(3);
    expect(o.svg).toContain('&lt;b&gt;&amp;');
    expect(o.svg).not.toContain('<script>');
  });

  it('refuses when nothing flows', () => {
    expect(refusal(formula, { flows: [flow('A', 'B', 0)] })).toContain('above zero');
  });
});

import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const b = (
  name: string,
  parent: string | null = null,
  chance: number | null = null,
  value = 0,
) => ({
  name,
  parent,
  chance,
  value,
});

it('marks the chosen path through later choices', () => {
  const o = run(formula, formula.spec.examples[1].inputs as any);
  const on = o.tree.filter((t: any) => t.chosen).map((t: any) => t.node);
  expect(on).toEqual([
    'Start',
    'Run test',
    'Positive',
    'Drill',
    'Oil (2)',
    'Dry (2)',
    'Negative',
    'Walk away (2)',
  ]);
  const off = o.decisions.find((d: any) => d.at === 'Negative');
  expect(off.choose).toBe('Walk away');
  expect(off.lead).toBeCloseTo(140000, 6);
});

it('gives ties to the first branch at any scale', () => {
  for (const k of [1e-6, 1, 1e9]) {
    const o = run(formula, {
      branches: [
        b('A', null, null, 0.3 * k),
        b('B'),
        b('x', 'B', 50, 0.1 * k),
        b('y', 'B', 50, 0.5 * k),
      ],
    });
    expect(o.best).toBe('A');
    expect(o.lead).toBe(0);
    expect(o.note).toContain('tie');
  }
});

it('accepts rows in any order and counts the root value', () => {
  const o = run(formula, {
    branches: [
      b('Win', 'Bet', 25, 100),
      b('Lose', 'Bet', 75),
      b('Bet', 'Root', null, -10),
      b('Root', null, null, 5),
      b('Fold', 'root'),
    ],
  });
  expect(o.best).toBe('Bet');
  expect(o.expected).toBeCloseTo(20, 10);
  expect(o.worst).toBe(-5);
});

it('ignores impossible outcomes and scales rounded chances', () => {
  const o = run(formula, { branches: [b('a', null, 100, 4), b('b', null, 0, -100)] });
  expect(o.worst).toBe(4);
  const r = run(formula, {
    branches: [b('a', null, 33.3, 3), b('b', null, 33.3), b('c', null, 33.3)],
  });
  expect(r.expected).toBeCloseTo(1, 10);
  expect(r.note).toContain('scaled');
});

it('handles odd and clashing names', () => {
  const o = run(formula, {
    branches: [
      b('__proto__', null, null, 1),
      b('Start', null, null, 2),
      b('constructor', null, null, 2),
      b('Start'),
    ],
  });
  expect(new Set(o.tree.map((t: any) => t.node)).size).toBe(5);
  expect(o.best).toBe('Start');
  expect(run(formula, { branches: [b('Only', null, null, 7)] }).expected).toBe(7);
});

it('handles a deep chain', () => {
  const rows = Array.from({ length: 100 }, (_, i) => b(`n${i}`, i ? `n${i - 1}` : null, 100, 1));
  expect(run(formula, { branches: rows }).expected).toBe(100);
});

it('refuses broken trees', () => {
  const no = (branches: any[]) => refusal(formula, { branches });
  expect(no([b('a'), b('x', 'a', 50), b('y', 'a')])).toContain('Some branches');
  expect(no([b('a'), b('a'), b('x', 'a')])).toContain('Several branches');
  expect(no([b('a'), b('x', 'y'), b('y', 'x')])).toContain('loop');
  expect(no([b('a', 'a')])).toContain('itself');
  expect(no([b(' ')])).toContain('needs a name');
  expect(no([b('x', 'y'), b('y', 'x')])).toContain('blank');
});

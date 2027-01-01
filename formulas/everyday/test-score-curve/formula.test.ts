import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('reaches the target average with caps and floors', () => {
  const rand = seeded(7);
  for (let i = 0; i < 300; i++) {
    const scores = Array.from({ length: 1 + (i % 12) }, () => Math.round(rand() * 110));
    const cap = i % 3 !== 0;
    const target = 1 + rand() * 99;
    const add = run(formula, { scores, method: 'meanAdd', target, cap });
    expect(add.curvedMean).toBeCloseTo(target, 6);
    if (scores.every((s) => s > 0)) {
      const scaled = run(formula, { scores, method: 'meanScale', target, cap });
      expect(scaled.curvedMean).toBeCloseTo(target, 6);
    }
  }
});

it('reaches the highest average scaling allows', () => {
  const r = run(formula, { scores: [0, 33.3, 71.7], method: 'meanScale', target: 200 / 3 });
  expect(r.curvedMean).toBeCloseTo(200 / 3, 6);
  const all = run(formula, { scores: [12.5, 80], method: 'meanAdd', target: 100 });
  expect(all.curvedMean).toBeCloseTo(100, 6);
});

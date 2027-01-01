import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const base = { strike: 100, upper: 110, wing: 10, premium: 4, stock: 100, multiplier: 1 };
const at = (strategy: string, target: number) => run(formula, { ...base, strategy, target }).profit;

it('pays the textbook amount for each strategy', () => {
  expect(at('shortPut', 90)).toBe(-6);
  expect(at('bearCall', 120)).toBe(-6);
  expect(at('bearPut', 90)).toBe(6);
  expect(at('shortStraddle', 110)).toBe(-6);
  expect(at('longStrangle', 120)).toBe(6);
  expect(at('shortStrangle', 105)).toBe(4);
  expect(at('protectivePut', 80)).toBe(-4);
});

it('breaks even at the reported prices', () => {
  for (const strategy of Object.keys(formula.spec.inputs.strategy.options!)) {
    const r = run(formula, { ...base, strategy, target: 100 });
    for (const b of r.breakevens.split(', '))
      expect(at(strategy, Number(b.slice(1)))).toBeCloseTo(0, 6);
  }
});

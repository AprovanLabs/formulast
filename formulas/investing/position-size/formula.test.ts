import { formatValue } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const shown = (inputs: Record<string, number | boolean>) =>
  formatValue(formula.spec.outputs.shares, run(formula, inputs).shares);

it('shows small fractional positions in full', () => {
  expect(shown({ account: 5000, entry: 60000, stop: 56000, fractional: true })).toBe('0.0125');
  expect(shown({ account: 2000, entry: 100000, stop: 95000, fractional: true })).toBe('0.004');
  expect(shown({ account: 25000, entry: 50, stop: 47.5 })).toBe('100');
});

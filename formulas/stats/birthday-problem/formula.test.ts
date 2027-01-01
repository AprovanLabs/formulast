import { formatValue } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const shown = (people: number, days: number) =>
  formatValue(formula.spec.outputs.shared, run(formula, { people, days }).shared);

it('shows tiny collision chances', () => {
  expect(shown(100, 2 ** 32)).toBe('0.00012%');
  expect(shown(10, 1e15)).toBe('4.5e-12%');
});

it('leaves ordinary chances at two decimals', () => expect(shown(23, 365)).toBe('50.73%'));

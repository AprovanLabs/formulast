import { formatValue } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import { precise } from '../_shared/common';
import formula from './formula';

const shown = (people: number, days: number) => {
  const o = run(formula, { people, days });
  const p = precise(formula.spec, o);
  return formatValue(p.spec.outputs.shared, p.outputs.shared);
};

it('shows tiny collision chances', () => {
  expect(shown(100, 2 ** 32)).toBe('0.000115%');
  expect(shown(2, 1e15)).toBe('1e-13%');
});

it('leaves ordinary chances at two decimals', () => expect(shown(23, 365)).toBe('50.73%'));

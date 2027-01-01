import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const mass = (s: string) => run(formula, { formula: s }).molarMass;

it('reads subscripts, nested brackets, and hydrate dots alike', () => {
  expect(mass('H₂O')).toBe(mass('H2O'));
  expect(mass('MgSO4.7H2O')).toBeCloseTo(mass('MgSO4') + 7 * mass('H2O'), 9);
  expect(mass('Ca3[(PO4)]2')).toBeCloseTo(mass('Ca3P2O8'), 9);
});

it('refuses malformed formulas', () => {
  for (const s of ['', '2H2O', 'H0', '()', 'Ca)2', '(H2O]', 'H2O.', 'Na+', 'MgSO4.5'])
    expect(refusal(formula, { formula: s })).toBeTruthy();
});

import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const cases: [number, number, string][] = [
  [95, 2, 'Sand'],
  [82, 6, 'Loamy sand'],
  [60, 10, 'Sandy loam'],
  [47, 4, 'Sandy loam'],
  [20, 15, 'Silt loam'],
  [40, 18, 'Loam'],
  [5, 5, 'Silt'],
  [60, 27, 'Sandy clay loam'],
  [32, 34, 'Clay loam'],
  [10, 34, 'Silty clay loam'],
  [52, 42, 'Sandy clay'],
  [7, 47, 'Silty clay'],
  [20, 60, 'Clay'],
];

it.each(cases)('classifies %d sand and %d clay as %s', (sand, clay, name) => {
  expect(run(formula, { sand, clay }).texture).toBe(name);
});

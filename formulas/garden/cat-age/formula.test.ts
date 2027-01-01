import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('matches the published chart', () => {
  const early = [0, 1, 2, 4, 6, 8, 10, 12];
  expect(early.map((_, months) => run(formula, { years: 0, months }).humanAge)).toEqual(early);
  expect(run(formula, { years: 1 }).humanAge).toBe(15);
  expect(run(formula, { years: 2 }).humanAge).toBe(24);
  expect(run(formula, { years: 25 }).humanAge).toBe(116);
  expect(run(formula, { years: 0, months: 9 }).humanAge).toBeCloseTo(13.2);
});

it('changes stage on the birthday', () => {
  const at = (years: number, months = 0) => run(formula, { years, months }).stage;
  expect([at(0, 11), at(1), at(6, 11), at(7), at(10, 11), at(11)]).toEqual([
    'Kitten',
    'Young adult',
    'Young adult',
    'Mature adult',
    'Mature adult',
    'Senior',
  ]);
});

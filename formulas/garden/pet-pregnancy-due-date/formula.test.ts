import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

it('lines up every timed starting point for the same pregnancy', () => {
  const a = run(formula, { basis: 'lh', start: '2027-05-01' });
  const b = run(formula, { basis: 'ovulation', start: '2027-05-03' });
  const c = run(formula, { basis: 'diestrus', start: '2027-05-09' });
  const dates = (r: Record<string, any>) => r.timeline.map((m: any) => m.on);
  expect(dates(b)).toEqual(dates(a));
  expect(dates(c)).toEqual(dates(a));
});

it('ignores the dog starting point for cats', () => {
  expect(run(formula, { animal: 'cat', basis: 'diestrus', start: '2027-05-01' }).length).toBe(65);
});

it('counts past the due date', () => {
  expect(run(formula, { start: '2027-03-01', today: '2027-05-05' }).remaining).toBe(-2);
});

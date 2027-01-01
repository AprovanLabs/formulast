import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { betaQuantiles } from './simulate';

const t = (task: string, optimistic: number, likely: number, pessimistic: number, after = '') => ({
  task,
  optimistic,
  likely,
  pessimistic,
  after,
});
const base = { start: '2027-03-01', week: 'every', trials: 5000 };
const level = (r: any, l: number) => r.confidence.find((c: any) => c.level === l).length;
const risk = (r: any, name: string) => r.risks.find((x: any) => x.task === name);
const near = (got: number, want: number, tol: number) =>
  expect(Math.abs(got - want)).toBeLessThan(tol);

// Reference values from scipy.stats and a 400,000-trial numpy simulation.
describe('one task (2, 4, 12)', () => {
  const one = { ...base, tasks: [t('A', 2, 4, 12)], deadline: '2027-03-06' };
  it('follows the PERT-beta distribution', () => {
    const r = run(formula, one);
    near(r.average, 5, 0.1);
    near(r.spread, 1.7321, 0.08);
    near(level(r, 50), 4.7667, 0.12);
    near(level(r, 80), 6.5026, 0.15);
    near(level(r, 90), 7.4533, 0.2);
    near(r.chance, 72.84, 2.5);
  });
  it('follows the triangular distribution', () => {
    const r = run(formula, { ...one, distribution: 'triangular' });
    near(r.average, 6, 0.12);
    near(r.spread, 2.1602, 0.08);
    near(level(r, 50), 5.6754, 0.15);
    near(level(r, 80), 8, 0.15);
    near(r.chance, 55, 2.5);
  });
});

it('inverts the beta distribution, including at the edges', () => {
  // Beta(1, 5): x = 1 − (1 − p)^(1/5). Beta(5, 1): x = p^(1/5).
  const a = betaQuantiles(1, 5);
  const b = betaQuantiles(5, 1);
  for (const p of [0.25, 0.5, 0.75]) {
    near(a[p * 256], 1 - (1 - p) ** 0.2, 0.002);
    near(b[p * 256], p ** 0.2, 0.002);
  }
});

it('captures merge bias on parallel paths', () => {
  const r = run(formula, {
    ...base,
    distribution: 'triangular',
    tasks: [t('A', 0, 5, 10), t('B', 0, 5, 10), t('Join', 0, 0, 0, 'A, B')],
  });
  near(level(r, 50), 6.1732, 0.12);
  near(level(r, 80), 7.7025, 0.12);
  near(risk(r, 'A').criticality, 50, 3);
  near(risk(r, 'A').criticality + risk(r, 'B').criticality, 100, 1e-6);
  expect(risk(r, 'Join').criticality).toBe(100);
});

it('agrees with a large simulation of the example network', () => {
  const r = run(formula, { ...formula.spec.examples[0].inputs, trials: 3000, seed: 11 });
  near(r.average, 37.57, 0.3);
  near(r.spread, 3.517, 0.2);
  near(level(r, 80), 40.456, 0.4);
  near(risk(r, 'Frontend').criticality, 54.1, 4);
  near(risk(r, 'Backend').criticality, 20.9, 4);
  near(risk(r, 'Data migration').criticality, 25, 4);
  near(risk(r, 'Data migration').sensitivity, 0.44, 0.08);
  expect(risk(r, 'Training material').criticality).toBe(0);
});

it('repeats for one seed and changes with another', () => {
  const i = { ...base, trials: 300, tasks: [t('A', 1, 2, 9)] };
  expect(run(formula, i).average).toBe(run(formula, i).average);
  expect(run(formula, { ...i, seed: 2 }).average).not.toBe(run(formula, i).average);
});

it('counts tied fixed paths and zero-length networks', () => {
  const r = run(formula, { ...base, trials: 200, tasks: [t('A', 3, 3, 3), t('B', 3, 3, 3)] });
  expect(r.risks.map((x: any) => x.criticality)).toEqual([100, 100]);
  const z = run(formula, { ...base, trials: 200, tasks: [t('__proto__', 0, 0, 0)] });
  expect(z.p80).toBe('2027-03-01');
});

it('misses a deadline that falls before any working day', () => {
  const r = run(formula, {
    start: '2027-03-06',
    deadline: '2027-03-07',
    trials: 200,
    tasks: [t('A', 1, 1, 1)],
  });
  expect(r.chance).toBe(0);
  expect(r.p50).toBe('2027-03-08');
});

it('refuses bad input', () => {
  expect(refusal(formula, { ...base, tasks: [t('A', 1, 5, 4)] })).toContain('in order');
  expect(refusal(formula, { ...base, tasks: [t('A', 1, 2, 3), t('a', 1, 2, 3)] })).toContain('Two');
  expect(refusal(formula, { ...base, tasks: [t('A', 1, 2, 3)], deadline: '2027-01-01' })).toContain(
    'deadline',
  );
});

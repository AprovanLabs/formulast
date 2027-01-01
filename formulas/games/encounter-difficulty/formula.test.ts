import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const party = [{ level: 1, count: 4 }];
const rate = (customXp: number) =>
  run(formula, { party, creatures: [{ rating: 'cr1', customXp }] }).difficulty;

it('rates an encounter by the lowest budget that covers it', () => {
  expect([200, 201, 300, 301, 400, 401].map(rate)).toEqual([
    'Low',
    'Moderate',
    'Moderate',
    'High',
    'High',
    'Above high',
  ]);
});

it('raises every budget with level', () => {
  let last = [0, 0, 0];
  for (let level = 1; level <= 20; level++) {
    const r = run(formula, { party: [{ level }] });
    const now = [r.low, r.moderate, r.high];
    for (let i = 0; i < 3; i++) expect(now[i]).toBeGreaterThan(last[i]);
    expect(r.low < r.moderate && r.moderate < r.high).toBe(true);
    last = now;
  }
});

it('flags crowds and strong creatures', () => {
  const crowd = run(formula, { party, creatures: [{ rating: 'crEighth', count: 9 }] });
  expect(crowd.notes).toContain('two creatures');
  const ogre = run(formula, { party, creatures: [{ rating: 'cr2' }] });
  expect(ogre.notes).toContain('CR is above');
  expect(ogre.difficulty).toBe('Above high');
});

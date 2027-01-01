import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const H = 3600;
const t = (task: string, h: number, after = '', buffer = 0) => ({
  task,
  length: h * H,
  after,
  buffer: buffer * H,
});
const row = (r: any, name: string) => r.plan.find((x: any) => x.task === name);

it('works back across midnight through a diamond', () => {
  const r = run(formula, {
    deadline: '2027-05-02T02:00',
    gap: H / 2,
    finalBuffer: H,
    tasks: [t('A', 2), t('B', 3, 'A'), t('C', 1, 'A', 1), t('D', 2, 'B, C')],
  });
  // D 23:00–01:00, B 19:30–22:30, C 20:30–21:30, A 17:00–19:00.
  expect(row(r, 'D')).toMatchObject({ begins: '2027-05-01T23:00', ends: '2027-05-02T01:00' });
  expect(row(r, 'B')).toMatchObject({ begins: '2027-05-01T19:30', ends: '2027-05-01T22:30' });
  expect(row(r, 'C')).toMatchObject({ begins: '2027-05-01T20:30', slack: H });
  expect(r.startBy).toBe('2027-05-01T17:00');
  expect(r.chain).toBe('A → B → D');
  expect(r.peak).toBe(2);
  expect(r.spare).toBeNull();
});

it('skips nights and weekends in working hours', () => {
  // Deadline on a Sunday: the last working moment is Friday 17:00.
  const r = run(formula, {
    deadline: '2027-03-07T12:00',
    clock: 'working',
    available: '2027-03-04T09:00',
    tasks: [t('A', 8), t('B', 8, 'A')],
  });
  expect(row(r, 'B')).toMatchObject({ begins: '2027-03-05T09:00', ends: '2027-03-05T17:00' });
  expect(row(r, 'A')).toMatchObject({ begins: '2027-03-04T09:00', ends: '2027-03-04T17:00' });
  expect(r.spare).toBe(0);
  expect(r.feasible).toBe(true);
});

it('matches a minute-by-minute count over working hours', () => {
  // 2027-03-10 is a Wednesday. Walk back one minute at a time.
  let at = Date.UTC(2027, 2, 10, 11, 20);
  for (let left = 20 * 60; left > 0; ) {
    at -= 60000;
    const d = new Date(at);
    const h = d.getUTCHours();
    if (d.getUTCDay() % 6 !== 0 && h >= 8 && h < 16) left--;
  }
  const r = run(formula, {
    deadline: '2027-03-10T11:20',
    clock: 'working',
    dayStart: '08:00',
    dayEnd: '16:00',
    tasks: [t('A', 20)],
  });
  expect(r.startBy).toBe(new Date(at).toISOString().slice(0, 16));
});

it('refuses bad networks and hours', () => {
  const deadline = '2027-03-10T12:00';
  expect(refusal(formula, { deadline, tasks: [t('A', 1, 'Q')] })).toContain('not listed');
  expect(refusal(formula, { deadline, tasks: [t('A', 1), t('A', 1)] })).toContain('Two entries');
  expect(
    refusal(formula, { deadline, tasks: [t('A', 2000)], clock: 'working', dayEnd: '10:00' }),
  ).toContain('1,000 working days');
  expect(run(formula, { deadline, tasks: [t('constructor', 1)] }).startBy).toBe('2027-03-10T11:00');
});

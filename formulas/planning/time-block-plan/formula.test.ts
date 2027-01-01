import { seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const at = (m: number) =>
  `2027-03-08T${String(8 + Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const day = { start: at(0), days: 1, dayStart: '08:00', dayEnd: '18:00' };
const P = ['low', 'medium', 'high'];
const t = (task: string, m: number, priority = 'medium', due: number | null = null) => ({
  task,
  length: m * 60,
  priority,
  due: due === null ? null : '2027-03-08',
  dueTime: due === null ? null : at(due).slice(11),
});

it('finds the best set of on-time tasks, checked by brute force', () => {
  const rnd = seeded(5);
  const int = (n: number) => Math.floor(rnd() * n);
  for (let c = 0; c < 40; c++) {
    const jobs = Array.from({ length: 9 }, () => ({
      len: 30 + 15 * int(10),
      due: 90 + 30 * int(18),
      rank: int(3),
    }));
    jobs.sort((a, b) => a.due - b.due);
    let best = 0;
    for (let mask = 0; mask < 512; mask++) {
      let [time, score] = [0, 0];
      for (let i = 0; i < 9; i++) {
        if (!(mask & (1 << i))) continue;
        time += jobs[i].len;
        if (time > jobs[i].due) {
          score = -1;
          break;
        }
        score += 100 ** jobs[i].rank;
      }
      best = Math.max(best, score);
    }
    const r = run(formula, {
      ...day,
      tasks: jobs.map((j, i) => t(`J${i}`, j.len, P[j.rank], j.due)),
    });
    const got = r.outcome.reduce(
      (s: number, o: any, i: number) => s + (o.status === 'onTime' ? 100 ** jobs[i].rank : 0),
      0,
    );
    expect(got).toBe(best);
    expect(r.optimal).toBe(true);
  }
});

it('puts important work first when deadlines allow', () => {
  const r = run(formula, {
    ...day,
    tasks: [t('Small', 60, 'low', 180), t('Big', 60, 'high', 300)],
  });
  expect(r.blocks.map((b: any) => b.task)).toEqual(['Big', 'Small']);
  const tight = run(formula, {
    ...day,
    tasks: [t('Small', 60, 'low', 90), t('Big', 60, 'high', 300)],
  });
  expect(tight.blocks.map((b: any) => b.task)).toEqual(['Small', 'Big']);
});

it('splits around a break or keeps tasks whole', () => {
  const i = { ...day, breakAt: '10:00', tasks: [t('Long', 180)] };
  expect(run(formula, i).blocks.map((b: any) => [b.begins, b.ends])).toEqual([
    [at(0), at(120)],
    [at(180), at(240)],
  ]);
  const whole = run(formula, { ...i, split: false });
  expect(whole.blocks[0].begins).toBe(at(180));
  const none = run(formula, { ...i, split: false, tasks: [t('Huge', 500)] });
  expect(none.unscheduled).toBe(1);
  expect(none.optimal).toBe(false);
  expect(none.doneBy).toBeNull();
  expect(none.problems[0].reason).toContain('unbroken');
});

it('reports overdue tasks', () => {
  const r = run(formula, {
    ...day,
    tasks: [{ ...t('Old', 60), due: '2027-03-08', dueTime: '07:00' }],
  });
  expect(r.late).toBe(1);
  expect(r.problems[0]).toMatchObject({ lateBy: 7200, reason: 'The deadline has already passed.' });
});

it('handles overnight shifts and days off', () => {
  const r = run(formula, {
    start: '2027-03-08T20:00',
    days: 3,
    dayStart: '22:00',
    dayEnd: '06:00',
    daysOff: ['2027-03-09'],
    tasks: [t('Night', 600)],
  });
  expect(r.blocks.map((b: any) => [b.begins, b.ends])).toEqual([
    ['2027-03-08T22:00', '2027-03-09T06:00'],
    ['2027-03-10T22:00', '2027-03-11T00:00'],
  ]);
});

it('refuses bad input', () => {
  expect(
    refusal(formula, {
      ...day,
      tasks: [t('A', 30)],
      busy: [{ date: '2027-03-08', from: '09:00', to: '09:00' }],
    }),
  ).toContain('busy');
  expect(refusal(formula, { ...day, start: at(600), tasks: [t('A', 30)] })).toContain('no free');
  expect(run(formula, { ...day, tasks: [t('__proto__', 30)] }).onTime).toBe(1);
});

it('reads a date-only deadline as the end of that workday', () => {
  const r = run(formula, {
    ...day,
    days: 2,
    busy: [{ date: '2027-03-08', from: '09:00', to: '18:00' }],
    tasks: [{ ...t('Memo', 120), due: '2027-03-08' }],
  });
  // Due at 18:00, done at 09:00 the next day.
  expect(r.problems[0].lateBy).toBe(15 * 3600);
  expect(refusal(formula, { ...day, tasks: [{ ...t('A', 30), dueTime: '10:00' }] })).toContain(
    'due date',
  );
});

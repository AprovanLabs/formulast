import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import expected from './expected.json';
import formula from './formula';

const t = (task: string, days: number, after = '') => ({ task, days, after });
const start = '2027-03-01';

// Worked out separately with networkx longest paths and numpy business days.
it('matches an independent implementation', () => {
  for (const c of expected) {
    const r = run(formula, {
      tasks: c.tasks,
      start: '2027-02-06',
      week: 'sunThu',
      holidays: ['2027-02-10', '2027-02-11', '2027-03-03'],
    });
    expect(r.duration).toBe(c.total);
    expect(r.pathCount).toBe(c.paths);
    r.offsets.forEach((o: any, i: number) => {
      const s = r.schedule[i];
      expect([
        o.es,
        o.ef,
        o.ls,
        o.lf,
        s.totalFloat,
        s.freeFloat,
        s.earlyStart,
        s.earlyFinish,
        s.lateStart,
        s.lateFinish,
      ]).toEqual(c.rows[i]);
    });
  }
});

it('accepts tasks listed out of order and in any case', () => {
  const r = run(formula, { start, tasks: [t('Ship', 2, 'build'), t('Build', 3)] });
  expect(r.criticalPath).toBe('Build → Ship');
  expect(r.finish).toBe('2027-03-05');
});

it('counts tied critical paths', () => {
  const r = run(formula, {
    start,
    tasks: [t('A', 1), t('B', 2, 'A'), t('C', 2, 'A'), t('D', 1, 'B, C')],
  });
  expect(r.pathCount).toBe(2);
  expect(r.criticalCount).toBe(4);
});

it('handles a project of milestones only', () => {
  const r = run(formula, { start: '2027-03-06', tasks: [t('A', 0), t('B', 0, 'A')] });
  expect(r.duration).toBe(0);
  expect(r.finish).toBe('2027-03-08');
});

it('exports each task as an all-day event', () => {
  const r = run(formula, { start, tasks: [t('A', 5)] });
  expect(r.calendar).toContain('DTSTART;VALUE=DATE:20270301');
  expect(r.calendar).toContain('DTEND;VALUE=DATE:20270306');
});

it('treats odd names as plain names', () => {
  const r = run(formula, { start, tasks: [t('__proto__', 1), t('constructor', 2, '__proto__')] });
  expect(r.duration).toBe(3);
});

it('refuses broken networks', () => {
  const no = (tasks: any[], more = {}) => refusal(formula, { start, tasks, ...more });
  expect(no([t('A', 1), t('B', 1, 'A, C'), t('C', 1, 'B'), t('D', 1, 'C')])).toContain('C → B → C');
  expect(no([t('A', 1, 'A')])).toContain('itself');
  expect(no([t('A', 1), t(' a ', 2)])).toContain('Two entries');
  expect(no([t(' ', 1)])).toContain('name');
  expect(no([t('A,B', 1)])).toContain('commas');
  expect(no([t('A', 1, 'toString')])).toContain('not listed');
  expect(no([t('A', 1)], { deadline: '2027-01-01' })).toContain('deadline');
});

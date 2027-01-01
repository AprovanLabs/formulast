import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const start = '2027-01-15';
const goals = [
  { name: 'Car', target: 9000, due: '2028-01-15', saved: 1000 },
  { name: 'Trip', target: 3000, due: '2027-05-15', saved: 0 },
  { name: 'Roof', target: 7000, due: '2028-07-15', saved: 500 },
];
const close = (a: number, b: number, tol = 1e-8) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

it('meets every deadline with exactly the needed amount', () => {
  for (const rate of [0, 3, 20]) {
    const { needed } = run(formula, { start, goals, rate, monthly: 0 });
    const r = run(formula, { start, goals, rate, monthly: needed });
    expect(r.onTime).toBe(3);
    expect(run(formula, { start, goals, rate, monthly: needed * 0.99 }).onTime).toBeLessThan(3);
  }
});

it('counts a deposit on the due date and not the day after', () => {
  const one = (due: string) =>
    run(formula, { start, monthly: 100, goals: [{ name: 'A', target: 1200, due }] }).needed;
  close(one('2027-05-15'), 300);
  close(one('2027-05-14'), 400);
});

it('keeps listed order for ties', () => {
  const r = run(formula, {
    start,
    monthly: 100,
    goals: [
      { name: 'B', target: 500, due: '2027-06-15' },
      { name: 'A', target: 500, due: '2027-06-15' },
    ],
  });
  expect(r.results[0].atDue).toBe(500);
  expect(r.results[1].atDue).toBe(0);
  expect(r.results[1].outcome).toBe('5 months late');
});

it('suggests deadline order when another split fails', () => {
  const r = run(formula, {
    start,
    monthly: 500,
    order: 'listed',
    goals: [
      { name: 'Later', target: 4000, due: '2027-11-15' },
      { name: 'Soon', target: 1000, due: '2027-03-15' },
    ],
  });
  expect(r.status).toContain('earliest deadline first');
});

it('needs nothing for goals already funded', () => {
  const r = run(formula, {
    start,
    monthly: 200,
    goals: [{ name: 'A', target: 1000, due: '2027-05-15', saved: 1500 }],
  });
  expect(r.needed).toBe(0);
  expect(r.binding).toBeNull();
  expect(r.finished).toBe(start);
  expect(r.spare).toBe(800);
});

it('gives up after ten years of saving nothing', () => {
  const r = run(formula, { start, goals, monthly: 0 });
  expect(r.onTime).toBe(0);
  expect(r.finished).toBeNull();
  expect(r.shortfall).toBe(17500);
  expect(r.results[0].outcome).toBe('Over 10 years late');
});

it('has no answer for a goal due before the first deposit', () => {
  const r = run(formula, {
    start,
    monthly: 100,
    late: 'stop',
    goals: [{ name: 'A', target: 1000, due: '2027-02-01', saved: 250 }],
  });
  expect(r.needed).toBeNull();
  expect(r.results[0].alone).toBeNull();
  expect(r.results[0].outcome).toBe('25% funded');
});

it('accepts names that look like object keys', () => {
  const r = run(formula, {
    start,
    monthly: 100,
    goals: ['__proto__', 'constructor', 'toString'].map((name) => ({
      name,
      target: 100,
      due: '2027-12-15',
    })),
  });
  expect(r.balances.columns).toEqual(['__proto__', 'constructor', 'toString']);
});

it('keeps each peak when thinning a long plan', () => {
  const r = run(formula, {
    start,
    monthly: 1000,
    goals: [
      { name: 'A', target: 5000, due: '2027-08-15' },
      { name: 'B', target: 50000, due: '2047-01-15' },
    ],
  });
  expect(r.balances.rows.length).toBeLessThanOrEqual(62);
  expect(Math.max(...r.balances.rows.map((row: number[]) => row[0]))).toBe(5000);
});

it('refuses bad goals', () => {
  const one = { name: 'A', target: 100, due: '2027-06-15' };
  const no = (g: { name: string; target: number; due: string }[], s = start) =>
    refusal(formula, { start: s, monthly: 10, goals: g });
  expect(no([one, { ...one, name: ' a ' }])).toContain('listed twice');
  expect(no([{ ...one, due: start }])).toContain('after the plan starts');
  expect(no([{ ...one, due: '2060-01-01' }])).toContain('30 years');
  expect(no([one], '1800-01-01')).toBeTruthy();
});

it('gives advice that meets every deadline when followed', () => {
  const advised = (status: string) =>
    [...status.matchAll(/\$([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
  const follow = (i: { monthly: number; goals: object[]; [k: string]: unknown }) => {
    const at = (o: object) => run(formula, { start: '2027-01-01', ...i, ...o } as never);
    const [add, other] = advised(at({}).status);
    expect(at({ monthly: i.monthly + add }).onTime).toBe(i.goals.length);
    if (other !== undefined)
      expect(at({ monthly: i.monthly + other, order: 'deadline' }).onTime).toBe(i.goals.length);
    return [add, other];
  };
  const trip = { name: 'Trip', target: 1000, due: '2028-01-01' };
  expect(follow({ monthly: 0, rate: 5, goals: [trip] })[0]).toBe(82);
  expect(follow({ monthly: 81, rate: 5, goals: [trip] })[0]).toBe(1);
  const pair = [
    { name: 'Trip', target: 3000, due: '2027-07-01' },
    { name: 'Car', target: 3000, due: '2028-01-01' },
  ];
  expect(follow({ monthly: 400, order: 'even', goals: pair })).toEqual([350, 100]);
  expect(follow({ monthly: 500, order: 'even', goals: pair })[0]).toBe(250);
  for (const order of ['deadline', 'even', 'listed'])
    for (const late of ['keep', 'stop'])
      for (const rate of [0, 7]) follow({ monthly: 600.5, order, late, rate, goals });
});

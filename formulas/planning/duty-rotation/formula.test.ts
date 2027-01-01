import { addDays, seeded } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const start = '2027-03-01';
const folk = (...n: string[]) => n.map((name) => ({ name }));

it('matches brute force on coverage and balance', () => {
  const rnd = seeded(3);
  for (let c = 0; c < 150; c++) {
    const P = 4;
    const T = c % 2 ? 4 : 7;
    const D = 1 + (c % 2);
    const share = Array.from({ length: P }, () => (c % 3 ? 1 : rnd() < 0.5 ? 0.5 : 1));
    const able = Array.from({ length: P }, () =>
      Array.from({ length: D }, (_, d) => d === 0 || rnd() < 0.6),
    );
    const can = Array.from({ length: P }, () => Array.from({ length: T }, () => rnd() < 0.65));
    const slots = Array.from({ length: T * D }, (_, i) => ({ t: Math.floor(i / D), d: i % D }));

    // Enumerate every rota, keeping the best coverage and then the lowest imbalance.
    const load = new Array(P).fill(0);
    const used = new Set<number>();
    let most = -1;
    let least = Infinity;
    const sum = share.reduce((a, b) => a + b, 0);
    const go = (i: number, covered: number) => {
      if (i === slots.length) {
        let cost = 0;
        for (let p = 0; p < P; p++) cost += (load[p] - (covered * share[p]) / sum) ** 2 / share[p];
        if (covered > most || (covered === most && cost < least)) [most, least] = [covered, cost];
        return;
      }
      const { t, d } = slots[i];
      for (let p = 0; p < P; p++) {
        if (!can[p][t] || !able[p][d] || used.has(p * T + t)) continue;
        used.add(p * T + t);
        load[p]++;
        go(i + 1, covered + 1);
        load[p]--;
        used.delete(p * T + t);
      }
      go(i + 1, covered);
    };
    go(0, 0);

    const r = run(formula, {
      start,
      cadence: 'daily',
      turns: T,
      duties: Array.from({ length: D }, (_, d) => ({ duty: `D${d}` })),
      people: share.map((s, p) => ({
        name: `P${p}`,
        share: s * 100,
        only: able[p].every(Boolean) ? '' : 'D0',
      })),
      timeOff: can.flatMap((row, p) =>
        row.flatMap((ok, t) => (ok ? [] : [{ person: `P${p}`, from: addDays(start, t) }])),
      ),
    });
    expect(r.rota.length - r.uncoveredCount).toBe(most);
    const cost = r.fairness.reduce(
      (s: number, x: any, p: number) => s + (x.load - x.target) ** 2 / share[p],
      0,
    );
    expect(cost).toBeCloseTo(least, 6);
    expect(r.optimal).toBe(true);
  }
});

it('follows shares and spreads turns out', () => {
  const r = run(formula, {
    start,
    turns: 10,
    people: [{ name: 'A' }, { name: 'B' }, { name: 'C', share: 50 }],
  });
  expect(r.fairness.map((x: any) => x.turns)).toEqual([4, 4, 2]);
  expect(r.backToBack).toBe(0);
});

it('balances weighted duties', () => {
  const r = run(formula, {
    start,
    cadence: 'daily',
    turns: 12,
    people: folk('A', 'B', 'C'),
    duties: [
      { duty: 'Cook', weight: 3 },
      { duty: 'Wash', weight: 1 },
    ],
  });
  expect(r.fairness.map((x: any) => x.load)).toEqual([16, 16, 16]);
});

it('scales shares by availability on request', () => {
  const r = run(formula, {
    start,
    cadence: 'daily',
    turns: 12,
    basis: 'available',
    people: folk('A', 'B'),
    timeOff: [{ person: 'B', from: start, to: addDays(start, 5) }],
  });
  expect(r.fairness.map((x: any) => x.turns)).toEqual([8, 4]);
});

it('lays out monthly turns and exports them', () => {
  const r = run(formula, { start: '2027-01-31', cadence: 'monthly', turns: 2, people: folk('A') });
  expect(r.rota.map((x: any) => [x.from, x.to])).toEqual([
    ['2027-01-31', '2027-02-27'],
    ['2027-02-28', '2027-03-30'],
  ]);
  expect(r.calendar).toContain('DTEND;VALUE=DATE:20270228');
  expect(r.calendar).toContain('SUMMARY:On call: A');
});

it('reports a rota nobody can cover', () => {
  const r = run(formula, {
    start,
    turns: 2,
    people: folk('__proto__'),
    duties: [{ duty: 'Desk', needed: 2 }],
    timeOff: [{ person: '__proto__', from: start, to: '2027-12-31' }],
  });
  expect(r.coverage).toBe(0);
  expect(r.uncovered[0].missing).toBe(2);
  expect(r.calendar).toBe('');
});

it('refuses bad input', () => {
  const i = { start, people: folk('A', 'B') };
  expect(refusal(formula, { ...i, people: folk('A', 'a') })).toContain('Two entries');
  expect(refusal(formula, { ...i, people: [{ name: 'A', only: 'Mop' }] })).toContain('not listed');
  expect(
    refusal(formula, { ...i, timeOff: [{ person: 'A', from: start, to: '2027-01-01' }] }),
  ).toContain('ends before');
  expect(refusal(formula, { ...i, turns: 90, duties: [{ duty: 'X', needed: 2 }] })).toContain(
    'slots',
  );
});

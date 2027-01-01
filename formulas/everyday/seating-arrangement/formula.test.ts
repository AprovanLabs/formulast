import { evaluate } from 'formulast';
import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

function brute(size: number[], cap: number[], apart: [number, number][], goal: string) {
  const at: number[] = [];
  const load = cap.map(() => 0);
  let best = Infinity;
  const go = (i: number) => {
    if (i === size.length) {
      const c =
        goal === 'fewest'
          ? load.filter((l) => l).length
          : load.reduce((s, l, t) => s + (l * l) / cap[t], 0);
      best = Math.min(best, c);
      return;
    }
    for (let t = 0; t < cap.length; t++) {
      if (load[t] + size[i] > cap[t]) continue;
      if (
        apart.some(
          ([a, b]) => (a === i && b < i && at[b] === t) || (b === i && a < i && at[a] === t),
        )
      )
        continue;
      at[i] = t;
      load[t] += size[i];
      go(i + 1);
      load[t] -= size[i];
    }
  };
  go(0);
  return best;
}

it('matches brute force for both goals', () => {
  const r = random(21);
  for (let c = 0; c < 150; c++) {
    const n = r.int(3, 7);
    const k = r.int(2, 4);
    const size = Array.from({ length: n }, () => r.int(1, 4));
    const same = r.int(3, 7);
    const cap = Array.from({ length: k }, () => (c % 2 ? same : r.int(3, 8)));
    const apart: [number, number][] = Array.from({ length: c % 3 ? r.int(0, 4) : 0 }, () => {
      const a = r.int(0, n - 1);
      return [a, (a + r.int(1, n - 1)) % n];
    });
    for (const goal of ['fewest', 'even']) {
      const inp = {
        guests: size.map((party, i) => ({ name: `G${i}`, party })),
        tables: cap.map((seats, i) => ({ table: `T${i}`, seats })),
        apart: apart.map(([a, b]) => ({ first: `G${a}`, second: `G${b}` })),
        goal,
      };
      const want = brute(size, cap, apart, goal);
      if (want === Infinity) {
        expect(evaluate(formula, inp).ok).toBe(false);
        continue;
      }
      const o = run(formula, inp);
      expect(o.optimal).toBe(true);
      const got =
        goal === 'fewest'
          ? o.used
          : o.occupancy.reduce((s: number, t: any) => s + t.guests ** 2 / t.capacity, 0);
      expect(got).toBeCloseTo(want, 8);
    }
  }
});

it('applies rules to whole groups', () => {
  const o = run(formula, {
    guests: [
      { name: 'A', group: 'Red' },
      { name: 'B', group: 'red ' },
      { name: 'C', group: 'Blue' },
      { name: 'D', group: 'Blue' },
    ],
    tables: [{ table: 'T', seats: 4, count: 2 }],
    apart: [{ first: 'RED', second: 'blue' }],
  });
  expect(o.used).toBe(2);
});

it('seats a long guest list at one table', () => {
  const guests = Array.from({ length: 100 }, (_, i) => ({ name: `${i}`.padEnd(40, 'x') }));
  expect(run(formula, { guests, tables: [{ table: '__proto__', seats: 100 }] }).used).toBe(1);
});

const parties = (sizes: number[]) => sizes.map((party, i) => ({ name: `G${i}`, party }));

it('spreads guests evenly when every seat is needed', () => {
  const guests = parties([2, 2, 2, 2, 3, 2, 4, 2, 5, 2, 2, 2, 2, 2, 3, 4, 2, 3, 3, 2, 2, 2, 5]);
  const o = run(formula, { guests, tables: [{ table: 'T', seats: 10, count: 6 }], goal: 'even' });
  expect(o.seated).toBe(60);
  expect(o.optimal).toBe(true);
  expect(o.occupancy.map((t: any) => t.guests)).toEqual([10, 10, 10, 10, 10, 10]);
});

it('finds a seating for both goals or neither in full rooms', () => {
  const r = random(3);
  for (let c = 0; c < 40; c++) {
    const k = r.int(5, 10);
    const cap = Array.from({ length: k }, () => (c % 2 ? 12 : r.int(8, 14)));
    const size: number[] = [];
    const home: number[] = [];
    cap.forEach((seats, t) => {
      for (let left = seats; left > 0; ) {
        let z = Math.min(left, r.int(2, 6));
        if (left - z === 1) z++;
        size.push(z);
        home.push(t);
        left -= z;
      }
    });
    const apart = [];
    for (let i = 0; c % 4 > 1 && i < 10; i++) {
      const a = r.int(0, size.length - 1);
      const b = r.int(0, size.length - 1);
      if (home[a] !== home[b]) apart.push({ first: `G${a}`, second: `G${b}` });
    }
    const tables = cap.map((seats, i) => ({ table: `T${i}`, seats }));
    for (const goal of ['fewest', 'even'])
      expect(run(formula, { guests: parties(size), tables, apart, goal }).used).toBe(k);
  }
  const inp = { guests: parties([4, 4, 4, 4, 4, 4]), tables: [{ table: 'T', seats: 6, count: 4 }] };
  for (const goal of ['fewest', 'even'])
    expect(refusal(formula, { ...inp, goal })).toContain('No seating fits');
});

it('refuses bad input', () => {
  const tables = [{ table: 'T', seats: 4, count: 2 }];
  const guests = [
    { name: 'A', group: 'G' },
    { name: 'B', group: 'G' },
    { name: 'C', group: '' },
  ];
  expect(refusal(formula, { guests: [{ name: 'A' }, { name: 'A' }], tables })).toContain('twice');
  expect(refusal(formula, { guests, tables, apart: [{ first: 'A', second: 'B' }] })).toContain(
    'same group',
  );
  expect(refusal(formula, { guests, tables, apart: [{ first: 'A', second: 'Q' }] })).toContain(
    'no guest or group',
  );
  expect(
    refusal(formula, {
      guests,
      tables: [{ table: 'T', seats: 9 }],
      apart: [{ first: 'A', second: 'C' }],
    }),
  ).toContain('only one table');
  expect(
    refusal(formula, {
      guests,
      tables: [
        { table: 'T', seats: 2, count: 30 },
        { table: 'U', seats: 2, count: 30 },
      ],
    }),
  ).toContain('at most 40');
});

import { evaluate } from 'formulast';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';
import { canSitOut, perfectMatching } from './matching';

const lcg = (seed: number) => {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
};

type P = { name: string; score: number; played: string[]; hadBye: boolean };
const input = (ps: P[], style: string) => ({
  style,
  players: ps.map((p) => ({ ...p, played: p.played.join(', ') })),
});

/** [squared gap in quarter points, style distance] of a set of pairs. */
function scorer(field: P[], style: string) {
  const group = (i: number) =>
    field.map((_, k) => k).filter((k) => field[k].score === field[i].score);
  return (i: number, j: number): [number, number] => {
    const d = (field[i].score - field[j].score) * 4;
    if (style === 'adjacent') return [d * d, j - i - 1];
    const gi = group(i);
    const gj = group(j);
    if (field[i].score === field[j].score) return [0, Math.abs(j - i - Math.ceil(gi.length / 2))];
    return [d * d, gi.length - 1 - gi.indexOf(i) + gj.indexOf(j)];
  };
}

const ranked = (ps: P[]) =>
  ps
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.score - a.p.score || a.i - b.i)
    .map((x) => x.p);

function brute(ps: P[], style: string) {
  const met = (a: P, b: P) => a.played.includes(b.name) || b.played.includes(a.name);
  const order = ranked(ps);
  const best = (field: P[]) => {
    const cost = scorer(field, style);
    let top: [number, number] | null = null;
    const go = (left: number[], a: number, b: number) => {
      if (!left.length) {
        if (!top || a < top[0] || (a === top[0] && b < top[1])) top = [a, b];
        return;
      }
      for (let k = 1; k < left.length; k++) {
        if (met(field[left[0]], field[left[k]])) continue;
        const [x, y] = cost(left[0], left[k]);
        go(
          left.filter((_, i) => i !== 0 && i !== k),
          a + x,
          b + y,
        );
      }
    };
    go(
      field.map((_, i) => i),
      0,
      0,
    );
    return top as [number, number] | null;
  };
  if (ps.length % 2 === 0) {
    const c = best(order);
    return c && [null, ...c];
  }
  for (const p of order.slice().reverse()) {
    if (p.hadBye) continue;
    const c = best(order.filter((q) => q !== p));
    if (c) return [p.name, ...c];
  }
  return null;
}

function actual(ps: P[], style: string) {
  const inp = input(ps, style);
  if (!evaluate(formula, inp).ok) return null;
  const o = run(formula, inp);
  const field = ranked(ps).filter((p) => p.name !== o.bye);
  const at = (n: string) => field.findIndex((p) => p.name === n);
  const cost = scorer(field, style);
  let a = 0;
  let b = 0;
  for (const g of o.pairings) {
    const [x, y] = cost(at(g.first), at(g.second));
    a += x;
    b += y;
  }
  expect(o.squaredGap * 16).toBe(a);
  return [o.bye, a, b];
}

function generate(seed: number, lo: number, span: number, d0: number, d1: number) {
  const f = lcg(seed);
  for (let i = 0; i < 5; i++) f();
  const n = lo + Math.floor(f() * span);
  const dens = d0 + f() * d1;
  const ps: P[] = Array.from({ length: n }, (_, i) => ({
    name: `p${i}`,
    score: Math.floor(f() * 7) / 2,
    played: [],
    hadBye: f() < 0.3,
  }));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) if (f() < dens) ps[i].played.push(`p${j}`);
  return ps;
}

it('matches brute force on small fields', () => {
  for (let t = 0; t < 300; t++) {
    const ps = generate(t + 1, 2, 8, 0, 0.7);
    const style = t % 2 ? 'adjacent' : 'fold';
    expect(actual(ps, style)).toEqual(brute(ps, style));
  }
});

// [bye, squared gap, style distance] from networkx.min_weight_matching.
const NETWORKX = [
  ['p6', 36, 3],
  ['p6', 20, 2],
  ['p11', 32, 6],
  ['p15', 8, 2],
  [null, 24, 7],
  [null, 56, 6],
  [null, 16, 4],
  [null, 8, 12],
  [null, 44, 6],
  ['p5', 96, 10],
  ['p10', 20, 5],
  ['p5', 28, 10],
  ['p11', 36, 18],
  [null, 28, 2],
  [null, 244, 10],
  null,
  [null, 408, 17],
  [null, 44, 22],
  null,
  ['p8', 56, 10],
  ['p12', 384, 10],
  ['p16', 28, 8],
  [null, 56, 0],
  [null, 8, 6],
  [null, 28, 3],
  [null, 24, 6],
  [null, 20, 10],
  ['p8', 112, 10],
  ['p12', 40, 6],
  ['p11', 28, 2],
];

it('matches networkx on larger fields', () => {
  NETWORKX.forEach((want, t) => {
    expect(actual(generate(t + 1, 10, 9, 0.3, 0.5), t % 2 ? 'adjacent' : 'fold')).toEqual(want);
  });
});

it('finds minimum perfect matchings and possible sit-outs', () => {
  const f = lcg(99);
  for (let t = 0; t < 200; t++) {
    const n = 2 * (1 + Math.floor(f() * 5));
    const c = new Array(n * n).fill(-1);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        if (f() < 0.7) c[i * n + j] = c[j * n + i] = Math.floor(f() * 20);
    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
      if (!mask) return 0;
      const hit = memo.get(mask);
      if (hit !== undefined) return hit;
      let i = 0;
      while (!(mask & (1 << i))) i++;
      let low = Infinity;
      for (let j = i + 1; j < n; j++)
        if (mask & (1 << j) && c[i * n + j] >= 0)
          low = Math.min(low, c[i * n + j] + solve(mask ^ (1 << i) ^ (1 << j)));
      memo.set(mask, low);
      return low;
    };
    const full = (1 << n) - 1;
    const m = perfectMatching(n, c);
    const got = m ? m.reduce((s, j, i) => s + (i < j ? c[i * n + j] : 0), 0) : Infinity;
    expect(got).toBe(solve(full));
    const odd = n - 1;
    const want = Array.from(
      { length: odd },
      (_, i) => solve(((1 << odd) - 1) ^ (1 << i)) < Infinity,
    );
    const can = canSitOut(odd, (i, j) => c[i * n + j] >= 0);
    expect(can.length ? can : want.map(() => false)).toEqual(want);
  }
});

it('balances colors over a whole event', () => {
  const f = lcg(5);
  const ps = Array.from({ length: 11 }, (_, i) => ({
    name: `p${i}`,
    score: 0,
    played: [] as string[],
    hadBye: false,
    history: '',
  }));
  const by = new Map(ps.map((p) => [p.name, p]));
  for (let r = 0; r < 6; r++) {
    const o = run(formula, {
      colors: true,
      players: ps.map((p) => ({ ...p, played: p.played.join(',') })),
    });
    by.get(o.bye)!.hadBye = true;
    by.get(o.bye)!.score += 1;
    for (const g of o.pairings) {
      const [w, b] = [by.get(g.first)!, by.get(g.second)!];
      w.history += 'W';
      b.history += 'B';
      w.played.push(b.name);
      const x = [0, 0.5, 1][Math.floor(f() * 3)];
      w.score += x;
      b.score += 1 - x;
    }
  }
  for (const p of ps) {
    const bal = [...p.history].reduce((s, c) => s + (c === 'W' ? 1 : -1), 0);
    expect(Math.abs(bal)).toBeLessThanOrEqual(3);
  }
});

it('gives white to whoever has had less of it', () => {
  const o = run(formula, {
    colors: true,
    players: [
      { name: '__proto__', score: 1, history: 'W' },
      { name: 'constructor', score: 1, history: 'b' },
    ],
  });
  expect(o.pairings[0].first).toBe('constructor');
});

it('handles withdrawn opponents and bad input', () => {
  const players = [
    { name: 'A', played: 'Gone' },
    { name: 'B', played: '' },
  ];
  expect(refusal(formula, { players })).toContain('Gone');
  expect(run(formula, { players, skipMissing: true }).games).toBe(1);
  expect(refusal(formula, { players: [{ name: 'A' }, { name: ' a ' }] })).toContain('twice');
  expect(refusal(formula, { players: [{ name: 'A', played: 'A' }, { name: 'B' }] })).toContain(
    'own',
  );
  expect(refusal(formula, { players: [{ name: 'A', score: 0.1 }, { name: 'B' }] })).toContain(
    '0.25',
  );
  expect(
    refusal(formula, { colors: true, players: [{ name: 'A', history: 'X' }, { name: 'B' }] }),
  ).toContain('W and B');
  expect(
    refusal(formula, {
      players: [
        { name: 'A', score: 2, played: 'B, C', hadBye: true },
        { name: 'B' },
        { name: 'C' },
      ],
    }),
  ).toContain('second bye');
});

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

/**
 * [squared gap in quarter points, float distance, fold distance] of a whole pairing.
 * Pairs hold positions in `field`, higher-ranked first.
 */
function score(field: P[], style: string, pairs: number[][]) {
  const group = (i: number) =>
    field.map((_, k) => k).filter((k) => field[k].score === field[i].score);
  const out = [0, 0, 0];
  const stay = pairs
    .filter(([i, j]) => field[i].score === field[j].score)
    .flat()
    .sort((x, y) => x - y);
  for (const [i, j] of pairs) {
    const d = (field[i].score - field[j].score) * 4;
    out[0] += d * d;
    if (style === 'adjacent') out[1] += j - i - 1;
    else if (d) {
      const gi = group(i);
      out[1] += gi.length - 1 - gi.indexOf(i) + group(j).indexOf(j);
    } else {
      const left = stay.filter((k) => field[k].score === field[i].score);
      out[2] += Math.abs(left.indexOf(j) - left.indexOf(i) - left.length / 2);
    }
  }
  return out;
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
    let top: number[] | null = null;
    const pairs: number[][] = [];
    const go = (left: number[]) => {
      if (!left.length) {
        const c = score(field, style, pairs);
        const k = top ? c.findIndex((v, i) => v !== top![i]) : 0;
        if (!top || (k >= 0 && c[k] < top[k])) top = c;
        return;
      }
      for (let k = 1; k < left.length; k++) {
        if (met(field[left[0]], field[left[k]])) continue;
        pairs.push([left[0], left[k]]);
        go(left.filter((_, i) => i !== 0 && i !== k));
        pairs.pop();
      }
    };
    go(field.map((_, i) => i));
    return top as number[] | null;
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
  const c = score(
    field,
    style,
    o.pairings.map((g: any) => [at(g.first), at(g.second)]),
  );
  expect(o.squaredGap * 16).toBe(c[0]);
  return [o.bye, ...c];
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

// [bye, squared gap, float distance, fold distance] from networkx.min_weight_matching.
const NETWORKX = [
  ['p6', 36, 3, 0],
  ['p6', 20, 2, 0],
  ['p11', 32, 5, 0],
  ['p15', 8, 2, 0],
  [null, 24, 5, 2],
  [null, 56, 6, 0],
  [null, 16, 3, 0],
  [null, 8, 12, 0],
  [null, 44, 4, 0],
  ['p5', 96, 10, 0],
  ['p10', 20, 4, 0],
  ['p5', 28, 10, 0],
  ['p11', 36, 15, 0],
  [null, 28, 2, 0],
  [null, 244, 10, 0],
  null,
  [null, 408, 17, 0],
  [null, 44, 22, 0],
  null,
  ['p8', 56, 10, 0],
  ['p12', 384, 10, 0],
  ['p16', 28, 8, 0],
  [null, 56, 0, 0],
  [null, 8, 6, 0],
  [null, 28, 0, 2],
  [null, 24, 6, 0],
  [null, 20, 6, 2],
  ['p8', 112, 10, 0],
  ['p12', 40, 6, 0],
  ['p11', 28, 2, 0],
];

it('matches networkx on larger fields', () => {
  NETWORKX.forEach((want, t) => {
    expect(actual(generate(t + 1, 10, 9, 0.3, 0.5), t % 2 ? 'adjacent' : 'fold')).toEqual(want);
  });
});

const field = (sizes: number[], played: Record<number, string> = {}) =>
  sizes
    .flatMap((k, g) => Array.from({ length: k }, () => sizes.length - 1 - g))
    .map((score, i) => ({ name: `${i + 1}`, score, played: played[i + 1] ?? '' }));
const pairsOf = (players: any[], style = 'fold') =>
  run(formula, { players, style })
    .pairings.map((g: any) => `${g.first}-${g.second}`)
    .join(' ');

it('floats the lowest seed of an odd group and folds the rest', () => {
  expect(pairsOf(field([5, 5]))).toBe('1-3 2-4 5-6 7-9 8-10');
  expect(pairsOf(field([3, 6, 3]))).toBe('1-2 3-4 5-7 6-8 9-10 11-12');
  expect(pairsOf(field([7, 7]))).toBe('1-4 2-5 3-6 7-8 9-12 10-13 11-14');
  expect(pairsOf(field([5, 5]), 'adjacent')).toBe('1-2 3-4 5-6 7-8 9-10');
  // An odd field: the bye leaves an even group behind.
  expect(pairsOf(field([5, 6]))).toBe('1-3 2-4 5-6 7-9 8-10');
});

it('folds around the players left when a rematch moves the float', () => {
  // 5 has met everyone below, so 4 floats and 1, 2, 3, 5 fold.
  expect(pairsOf(field([5, 5], { 5: '6,7,8,9,10' }))).toBe('1-3 2-5 4-6 7-9 8-10');
  // 6 has met everyone above, so 7 moves up and 6, 8, 9, 10 fold.
  expect(pairsOf(field([5, 5], { 6: '1,2,3,4,5' }))).toBe('1-3 2-4 5-7 6-9 8-10');
  // 5 and 6 have met the whole group, so both float.
  expect(pairsOf(field([6, 6], { 5: '1,2,3,4,6', 6: '1,2,3,4' }))).toMatch(
    /^1-3 2-4 5-[78] 6-[78] 9-11 10-12$/,
  );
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

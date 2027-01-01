import { evaluate } from 'formulast';
import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const names = ['A', 'B', 'C', 'D', 'E', 'F'];

function perms(xs: number[]): number[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

function valid(p: number[], ok: (a: number, b: number) => boolean, pattern: string) {
  if (!p.every((r, g) => ok(g, r))) return false;
  if (pattern !== 'any' && p.some((r, g) => p[r] === g)) return false;
  if (pattern === 'oneLoop') {
    let k = 0;
    let at = 0;
    do {
      at = p[at];
      k++;
    } while (at !== 0);
    return k === p.length;
  }
  return true;
}

function instance(n: number, density: number, seed: number) {
  const r = random(seed);
  const ban = new Set<string>();
  const exclusions = [];
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++)
      if (a !== b && r.chance(density)) {
        ban.add(`${a}>${b}`);
        exclusions.push({ giver: names[a], recipient: names[b], direction: 'oneWay' });
      }
  return {
    people: names.slice(0, n).map((name) => ({ name })),
    exclusions,
    ok: (a: number, b: number) => a !== b && !ban.has(`${a}>${b}`),
  };
}

it('agrees with brute force on whether a draw exists', () => {
  for (let s = 0; s < 120; s++) {
    const n = 4 + (s % 3);
    const { people, exclusions, ok } = instance(n, 0.45, s);
    const all = perms(people.map((_, i) => i));
    for (const pattern of ['any', 'noSwaps', 'oneLoop']) {
      const exists = all.some((p) => valid(p, ok, pattern));
      const inp = { people, exclusions, pattern, seed: s };
      if (exists) run(formula, inp);
      else expect(refusal(formula, inp)).toContain('No draw is possible');
    }
  }
});

it.each([
  ['any', 0.1],
  ['noSwaps', 0.2],
  ['oneLoop', 0.15],
  ['any', 0.5],
  ['noSwaps', 0.45],
  ['oneLoop', 0.4],
])('draws evenly for %s at density %f', (pattern, density) => {
  let inst = instance(5, density, 1);
  let all: number[][] = [];
  for (let s = 1; all.length < 3; s++) {
    inst = instance(5, density, s);
    all = perms([0, 1, 2, 3, 4]).filter((p) => valid(p, inst.ok, pattern));
  }
  const counts = new Map<string, number>();
  const trials = 3000;
  for (let seed = 0; seed < trials; seed++) {
    const r = evaluate(formula, {
      people: inst.people,
      exclusions: inst.exclusions,
      pattern,
      seed,
    });
    if (!r.ok) throw new Error(r.error);
    const key = (r.outputs.draw as any[]).map((d) => d.recipient).join('');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const mean = trials / all.length;
  let chi = 0;
  for (const p of all) {
    const c = counts.get(p.map((i) => names[i]).join('')) ?? 0;
    chi += (c - mean) ** 2 / mean;
  }
  const df = all.length - 1;
  expect(chi).toBeLessThan(df + 6 * Math.sqrt(2 * df) + 10);
});

it('is repeatable for a seed', () => {
  const inp = formula.spec.examples[0].inputs as any;
  expect(run(formula, inp)).toEqual(run(formula, inp));
});

it('finds draws in large, tightly ruled groups', () => {
  const people = Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, group: `H${i % 3}` }));
  for (const pattern of ['any', 'noSwaps', 'oneLoop']) run(formula, { people, pattern });
});

it('handles several groups and odd names', () => {
  const o = run(formula, {
    people: [
      { name: '__proto__', group: 'constructor, x' },
      { name: 'constructor', group: 'X' },
      { name: 'toString', group: 'y' },
      { name: 'valueOf', group: 'y' },
    ],
  });
  expect(o.loops).toBe(1);
});

it('explains refusals', () => {
  const people = names.slice(0, 4).map((name) => ({ name }));
  expect(refusal(formula, { people: [{ name: 'A' }, { name: 'a' }] })).toContain('twice');
  expect(refusal(formula, { people: people.slice(0, 2) })).toContain('allow swaps');
  expect(run(formula, { people: people.slice(0, 2), pattern: 'any' }).swaps).toBe(1);
  expect(refusal(formula, { people, exclusions: [{ giver: 'A', recipient: 'Z' }] })).toContain(
    'not in the list',
  );
  expect(
    refusal(formula, {
      people,
      exclusions: ['B', 'C', 'D'].map((g) => ({ giver: g, recipient: 'A', direction: 'oneWay' })),
    }),
  ).toContain('nobody is allowed to give to A');
  expect(
    refusal(formula, {
      people,
      exclusions: ['B', 'C', 'D'].map((g) => ({ giver: 'A', recipient: g, direction: 'oneWay' })),
    }),
  ).toContain('A has nobody');
});

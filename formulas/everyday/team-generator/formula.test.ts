import { evaluate } from 'formulast';
import { random } from 'formulast/lib/random';
import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const list = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}` }));

/** Lowest RMS imbalance over every split, or null. */
function brute(skill: number[], k: number, rules: { a: number; b: number; same: boolean }[]) {
  const n = skill.length;
  // Close "together" transitively.
  const g = skill.map((_, i) => i);
  for (let pass = 0; pass < n; pass++)
    for (const r of rules)
      if (r.same) {
        const m = Math.min(g[r.a], g[r.b]);
        g[r.a] = g[r.b] = m;
      }
  const base = Math.floor(n / k);
  const extra = n % k;
  const mu = skill.reduce((a, b) => a + b, 0) / n;
  const at: number[] = [];
  const load = new Array(k).fill(0);
  let best = Infinity;
  const go = (i: number) => {
    if (i === n) {
      if (load.filter((l) => l > base).length !== extra) return;
      const s = new Array(k).fill(0);
      at.forEach((t, j) => {
        s[t] += skill[j];
      });
      best = Math.min(best, Math.sqrt(s.reduce((c, v, t) => c + (v / load[t] - mu) ** 2, 0) / k));
      return;
    }
    for (let t = 0; t < k; t++) {
      if (load[t] >= base + (extra ? 1 : 0)) continue;
      let ok = true;
      for (let j = 0; j < i && ok; j++) {
        if (g[j] === g[i] && at[j] !== t) ok = false;
        if (
          at[j] === t &&
          rules.some(
            (r) =>
              !r.same &&
              ((g[r.a] === g[i] && g[r.b] === g[j]) || (g[r.b] === g[i] && g[r.a] === g[j])),
          )
        )
          ok = false;
      }
      if (!ok) continue;
      at[i] = t;
      load[t]++;
      go(i + 1);
      load[t]--;
      at.length = i;
      if (load[t] === 0) break;
    }
  };
  if (rules.some((r) => !r.same && g[r.a] === g[r.b])) return null;
  go(0);
  return best === Infinity ? null : best;
}

it('matches brute force on small groups', () => {
  const r = random(11);
  for (let c = 0; c < 60; c++) {
    const n = r.int(4, 8);
    const k = r.int(2, 3);
    const skill = Array.from({ length: n }, () => r.int(0, 20));
    const rules = Array.from({ length: r.int(0, 3) }, () => {
      const a = r.int(0, n - 1);
      return { a, b: (a + r.int(1, n - 1)) % n, same: r.chance(0.4) };
    });
    const inp = {
      people: skill.map((s, i) => ({ name: `P${i}`, skill: s })),
      teamCount: k,
      rules: rules.map((x) => ({
        first: `P${x.a}`,
        second: `P${x.b}`,
        rule: x.same ? 'together' : 'apart',
      })),
    };
    const want = brute(skill, k, rules);
    if (want === null) {
      expect(evaluate(formula, inp).ok).toBe(false);
      expect(evaluate(formula, { ...inp, method: 'balanced' }).ok).toBe(false);
      continue;
    }
    run(formula, inp);
    const o = run(formula, { ...inp, method: 'balanced' });
    expect(o.optimal).toBe(true);
    expect(o.spread).toBeCloseTo(want, 8);
  }
});

it('pairs people about equally often at random', () => {
  const people = list(6);
  const together = new Map<string, number>();
  const trials = 1500;
  for (let seed = 0; seed < trials; seed++) {
    const o = run(formula, { people, seed });
    for (const p of o.roster.slice(1))
      if (p.teamNumber === 1) together.set(p.name, (together.get(p.name) ?? 0) + 1);
  }
  // Each other person shares P0's team of three with probability 2/5.
  for (let i = 1; i < 6; i++) {
    const share = (together.get(`P${i}`) ?? 0) / trials;
    expect(Math.abs(share - 0.4)).toBeLessThan(0.06);
  }
});

it('balances large groups far better than chance', () => {
  const r = random(3);
  const people = list(60).map((p) => ({ ...p, skill: r.int(1000, 2000) }));
  const o = run(formula, { people, teamCount: 5, method: 'balanced' });
  expect(o.spread).toBeLessThan(5);
});

it('handles long lists and odd names', () => {
  const people = Array.from({ length: 120 }, (_, i) => ({ name: `${i}`.padEnd(40, 'x') }));
  expect(run(formula, { people }).teams[0].members.length).toBeLessThan(6000);
  const o = run(formula, { people: [{ name: '__proto__' }, { name: 'constructor' }] });
  expect(o.made).toBe(2);
});

it('refuses contradictions', () => {
  const people = list(4);
  expect(refusal(formula, { people, teamCount: 5 })).toContain('only 4');
  expect(refusal(formula, { people, splitBy: 'size', perTeam: 4 })).toContain('one team');
  expect(
    refusal(formula, {
      people,
      rules: [
        { first: 'P0', second: 'P1', rule: 'together' },
        { first: 'P1', second: 'P0', rule: 'apart' },
      ],
    }),
  ).toContain('both together and apart');
  expect(
    refusal(formula, {
      people,
      rules: [
        { first: 'P0', second: 'P1', rule: 'together' },
        { first: 'P1', second: 'P2', rule: 'together' },
      ],
    }),
  ).toContain('at most 2');
  expect(refusal(formula, { people, rules: [{ first: 'P0', second: 'P0' }] })).toContain('twice');
  expect(refusal(formula, { people, teamNames: ['X', 'x'] })).toContain('different name');
});

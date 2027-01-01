import { seeded } from 'formulast';
import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

type Row = { risk: string; chance: number; impact: number; kind: 'threat' | 'opportunity' };

/** Exact quantile by convolving whole multiples of `unit`. */
function exact(rows: Row[], unit: number, confidence: number) {
  let dist = new Map<number, number>([[0, 1]]);
  for (const r of rows) {
    const p = r.chance / 100;
    const s = Math.round(((r.kind === 'threat' ? 1 : -1) * r.impact) / unit);
    const next = new Map<number, number>();
    for (const [l, q] of dist) {
      next.set(l, (next.get(l) ?? 0) + q * (1 - p));
      next.set(l + s, (next.get(l + s) ?? 0) + q * p);
    }
    dist = next;
  }
  let acc = 0;
  for (const [l, q] of [...dist].sort((a, b) => a[0] - b[0])) {
    acc += q;
    if (acc >= confidence / 100 - 1e-12) return Math.max(0, l * unit);
  }
  return 0;
}

const row = (i: number, chance: number, impact: number, gain = false): Row => ({
  risk: `R${i}`,
  chance,
  impact,
  kind: gain ? 'opportunity' : 'threat',
});

it('keeps small risks intact beside one very large one', () => {
  for (const big of [3e6, 5e6, 1e11]) {
    const risks = [row(0, 2, big), ...Array.from({ length: 20 }, (_, i) => row(i + 1, 50, 1000))];
    expect(run(formula, { risks }).reserve).toBeCloseTo(12000, 4);
  }
  const likely = [row(0, 30, 5e6), ...Array.from({ length: 20 }, (_, i) => row(i + 1, 50, 1000))];
  // 0.7 + 0.3 × P(X ≤ 9) = 0.824 and 0.7 + 0.3 × P(X ≤ 8) = 0.776.
  expect(run(formula, { risks: likely }).reserve).toBeCloseTo(5009000, 4);
});

it('stays close to exact convolution on varied registers', () => {
  const rand = seeded(11);
  for (let trial = 0; trial < 8; trial++) {
    const risks = Array.from({ length: 30 }, (_, i) =>
      row(i, 5 + Math.floor(rand() * 60), 1 + Math.floor(rand() * 400), rand() < 0.2),
    );
    risks.push(row(30, 10, 90000), row(31, 100, 250));
    for (const confidence of [50, 80, 95]) {
      const want = exact(risks, 1, confidence);
      const got = run(formula, { risks, confidence }).reserve;
      expect(Math.abs(got - want)).toBeLessThan(40);
    }
  }
});

it('handles a register of only certain risks', () => {
  const risks = Array.from({ length: 15 }, (_, i) => row(i, 100, 100));
  expect(run(formula, { risks }).reserve).toBe(1500);
});

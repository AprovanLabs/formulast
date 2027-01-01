import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';

const p = (first: string, second: string, strength: number) => ({ first, second, strength });
const g = (rows: (number | string | null)[][], names = ['A', 'B', 'C']) => ({
  entry: 'grid',
  matrix: { columns: names, labels: names, rows },
});

describe('pairwise comparison', () => {
  it('reproduces Saaty’s drink example', () => {
    const o = run(formula, formula.spec.examples[1].inputs as any);
    // Published to three decimals in Saaty (2008).
    const want = [0.327, 0.19, 0.177, 0.129, 0.116, 0.042, 0.019];
    o.weights.forEach((w: any, i: number) => {
      expect(Math.abs(w.weight / 100 - want[i])).toBeLessThan(0.0006);
    });
    expect(o.ratio).toBeCloseTo(0.022, 3);
  });

  it('solves a 3×3 matrix in closed form', () => {
    // For n = 3 the eigenvector equals the row geometric means and λmax = 1 + r + 1/r.
    const [a, b, c] = [3, 7, 2];
    const o = run(formula, { pairs: [p('A', 'B', a), p('A', 'C', b), p('B', 'C', c)] });
    const gm = [Math.cbrt(a * b), Math.cbrt(c / a), Math.cbrt(1 / (b * c))];
    const s = gm[0] + gm[1] + gm[2];
    o.weights.forEach((w: any, i: number) => {
      expect(w.weight).toBeCloseTo((100 * gm[i]) / s, 9);
    });
    const r = Math.cbrt((a * c) / b);
    expect(o.lambda).toBeCloseTo(1 + r + 1 / r, 10);
    expect(o.ratio).toBeCloseTo((r + 1 / r - 2) / 2 / 0.58, 10);
    expect(o.worst).toContain('3 judgments');
  });

  it('reads either triangle of the grid and rounded reciprocals', () => {
    const a = run(formula, { pairs: [p('A', 'B', 3), p('A', 'C', 7), p('C', 'B', 0.5)] });
    const b = run(
      formula,
      g([
        [null, null, null],
        ['1/3', 1, null],
        [0.14, '1/2', null],
      ]),
    );
    expect(b.weights[0].weight).toBeCloseTo(a.weights[0].weight, 10);
  });

  it('treats a cycle as a tie', () => {
    const o = run(formula, {
      pairs: [p('__proto__', 'constructor', 2), p('constructor', 'x', 2), p('x', '__proto__', 2)],
    });
    expect(o.top).toBe('Tie among 3 items');
    expect(o.verdict).toContain('Too inconsistent');
  });

  it('adopts a name given on only one axis', () => {
    const o = run(formula, {
      entry: 'grid',
      matrix: {
        columns: ['1', '2'],
        labels: ['Tea', 'Coffee'],
        rows: [
          [1, 3],
          [null, 1],
        ],
      },
    });
    expect(o.top).toBe('Tea');
  });

  it('refuses bad judgments', () => {
    expect(refusal(formula, {})).toContain('at least one');
    expect(refusal(formula, { pairs: [p('A', 'a', 2)] })).toContain('itself');
    expect(refusal(formula, { pairs: [p('A', 'B', 2), p('B', 'A', 2)] })).toContain(
      'more than once',
    );
    expect(refusal(formula, { pairs: [p('A', 'B', 0.7)] })).toContain('scale');
    expect(
      refusal(formula, { pairs: Array.from({ length: 11 }, (_, i) => p('A', `B${i}`, 1)) }),
    ).toContain('at most 10');
    expect(
      refusal(
        formula,
        g([
          [1, 3, 2],
          [3, 1, 2],
          [null, null, 1],
        ]),
      ),
    ).toContain('disagree');
    expect(
      refusal(
        formula,
        g(
          [
            [2, 3],
            [null, 1],
          ],
          ['A', 'B'],
        ),
      ),
    ).toContain('diagonal');
    expect(
      refusal(
        formula,
        g(
          [
            [1, '2/3'],
            [null, 1],
          ],
          ['A', 'B'],
        ),
      ),
    ).toContain('not a judgment');
    expect(
      refusal(formula, {
        entry: 'grid',
        matrix: {
          columns: ['B', 'A'],
          labels: ['A', 'B'],
          rows: [
            [1, 2],
            [null, 1],
          ],
        },
      }),
    ).toContain('same order');
  });
});

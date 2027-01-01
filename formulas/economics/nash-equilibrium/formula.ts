import { check, defineFormula, f, formatNumber } from 'formulast';
import { num, text } from '../_shared/fields';

const MAXN = 5;

/** Solves a square linear system, or returns null when it is singular. */
function linear(M: number[][], v: number[]): number[] | null {
  const n = v.length;
  const A = M.map((r, i) => [...r, v[i]]);
  let scale = 0;
  for (const r of M) for (const x of r) scale = Math.max(scale, Math.abs(x));
  const eps = 1e-10 * Math.max(scale, 1e-300);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) <= eps) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = A[r][c] / A[c][c];
      if (k !== 0) for (let j = c; j <= n; j++) A[r][j] -= k * A[c][j];
    }
  }
  return A.map((r, i) => r[n] / r[i]);
}

function subsets(n: number, k: number): number[][] {
  const out: number[][] = [];
  for (let m = 1; m < 1 << n; m++) {
    const s: number[] = [];
    for (let i = 0; i < n; i++) if (m & (1 << i)) s.push(i);
    if (s.length === k) out.push(s);
  }
  return out;
}

function game(r: string[], c: string[], v: number[][]) {
  return r.flatMap((row, i) =>
    c.map((col, j) => ({ row, col, rowPay: v[i][2 * j], colPay: v[i][2 * j + 1] })),
  );
}

export default defineFormula({
  title: 'Nash equilibrium',
  summary: 'Finds the pure and mixed strategy Nash equilibria of a two-player game.',
  about:
    'List each cell of the payoff matrix as a row: the row player’s strategy, the column player’s strategy, and both payoffs. In a Nash equilibrium neither player can do better by changing strategy alone. When no single pair of strategies works, or when there are several, players may mix strategies with set probabilities. The search tries every pair of equally sized strategy sets, which finds all equilibria of ordinary games up to 5 × 5. Games with many tied payoffs can have a whole range of equilibria, and then only some are listed.',
  tags: [
    'game theory',
    'payoff matrix',
    'mixed strategy',
    'dominant strategy',
    'prisoners dilemma',
    'battle of the sexes',
    'matching pennies',
    'bimatrix game',
    'find the nash equilibrium',
  ],
  equation:
    'pure: each strategy is a best reply to the other\nmixed: each player’s mix makes the other indifferent among the strategies used',
  sources: [
    {
      title: 'Nash, Equilibrium points in n-person games, PNAS 36 (1950)',
      url: 'https://doi.org/10.1073/pnas.36.1.48',
    },
    {
      title:
        'von Stengel, Equilibrium Computation for Two-Player Games in Strategic and Extensive Form (2007)',
    },
  ],
  inputs: {
    payoffs: f.table({
      label: 'Payoffs',
      help: 'One line per pair of strategies. Up to 5 strategies per player.',
      min: 4,
      max: 25,
      columns: {
        row: f.text({ label: 'Row strategy', maxLength: 30 }),
        col: f.text({ label: 'Column strategy', maxLength: 30 }),
        rowPay: f.number({ label: 'Row payoff', min: -1e9, max: 1e9 }),
        colPay: f.number({ label: 'Column payoff', min: -1e9, max: 1e9 }),
      },
    }),
  },
  outputs: {
    result: text('Nash equilibrium'),
    pureCount: f.integer({ label: 'Pure strategy equilibria' }),
    mixedCount: f.integer({ label: 'Mixed strategy equilibria' }),
    rowDominant: text('Row player’s dominant strategy'),
    colDominant: text('Column player’s dominant strategy'),
    note: f.optional(text('Note')),
    equilibria: f.table({
      label: 'Equilibria',
      columns: {
        kind: text('Type'),
        row: text('Row player'),
        col: text('Column player'),
        rowPay: num('Row payoff', 3),
        colPay: num('Column payoff', 3),
      },
    }),
  },
  compute: ({ payoffs }) => {
    const rows: string[] = [];
    const cols: string[] = [];
    const idx = (list: string[], s: string) => {
      const t = s.trim();
      check(t, 'Name every strategy.', 'payoffs');
      let i = list.indexOf(t);
      if (i < 0) i = list.push(t) - 1;
      return i;
    };
    const cells = payoffs.map((p) => ({
      i: idx(rows, p.row),
      j: idx(cols, p.col),
      a: p.rowPay,
      b: p.colPay,
    }));
    const m = rows.length;
    const n = cols.length;
    check(m >= 2 && n >= 2, 'Each player needs at least two strategies.', 'payoffs');
    check(m <= MAXN && n <= MAXN, `Use at most ${MAXN} strategies per player.`, 'payoffs');
    const A = rows.map(() => cols.map(() => Number.NaN));
    const B = rows.map(() => cols.map(() => Number.NaN));
    let scale = 1;
    for (const c of cells) {
      check(Number.isNaN(A[c.i][c.j]), `(${rows[c.i]}, ${cols[c.j]}) appears twice.`, 'payoffs');
      A[c.i][c.j] = c.a;
      B[c.i][c.j] = c.b;
      scale = Math.max(scale, Math.abs(c.a), Math.abs(c.b));
    }
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++)
        check(!Number.isNaN(A[i][j]), `Add the payoffs for (${rows[i]}, ${cols[j]}).`, 'payoffs');
    const tol = 1e-9 * scale;
    const R = rows.map((_, i) => i);
    const C = cols.map((_, j) => j);

    const eq: { kind: string; row: string; col: string; rowPay: number; colPay: number }[] = [];
    for (const i of R)
      for (const j of C)
        if (R.every((k) => A[k][j] <= A[i][j] + tol) && C.every((k) => B[i][k] <= B[i][j] + tol))
          eq.push({ kind: 'Pure', row: rows[i], col: cols[j], rowPay: A[i][j], colPay: B[i][j] });
    const pureCount = eq.length;

    const dominant = (
      mine: number[],
      theirs: number[],
      pay: (s: number, t: number) => number,
      names: string[],
    ) => {
      for (const s of mine)
        if (mine.every((o) => o === s || theirs.every((t) => pay(s, t) > pay(o, t) + tol)))
          return names[s];
      return 'None';
    };

    let degenerate = false;
    const show = (p: number[], names: string[]) =>
      p
        .map((v, i) => (v > 0 ? `${names[i]} ${formatNumber(v * 100, { decimals: 1 })}%` : ''))
        .filter(Boolean)
        .join(', ');
    // Mix over `mix` that makes every strategy in `reply` equally good.
    const indifferent = (mix: number[], reply: number[], pay: (r: number, s: number) => number) => {
      const k = mix.length;
      const M = reply.map((r) => [...mix.map((s) => pay(r, s)), -1]);
      M.push([...mix.map(() => 1), 0]);
      const sol = linear(M, [...reply.map(() => 0), 1]);
      if (!sol) return null;
      return { p: sol.slice(0, k), v: sol[k] };
    };
    for (let k = 2; k <= Math.min(m, n); k++)
      for (const S of subsets(m, k))
        for (const T of subsets(n, k)) {
          const y = indifferent(T, S, (r, s) => A[r][s]);
          const x = indifferent(S, T, (r, s) => B[s][r]);
          if (!x || !y) {
            degenerate = true;
            continue;
          }
          if (x.p.some((v) => v <= 1e-9) || y.p.some((v) => v <= 1e-9)) continue;
          const px = R.map(() => 0);
          const py = C.map(() => 0);
          S.forEach((s, t) => {
            px[s] = x.p[t];
          });
          T.forEach((s, t) => {
            py[s] = y.p[t];
          });
          const okA = R.every((i) => C.reduce((t, j) => t + A[i][j] * py[j], 0) <= y.v + tol * 100);
          const okB = C.every((j) => R.reduce((t, i) => t + B[i][j] * px[i], 0) <= x.v + tol * 100);
          if (okA && okB)
            eq.push({
              kind: 'Mixed',
              row: show(px, rows),
              col: show(py, cols),
              rowPay: y.v,
              colPay: x.v,
            });
        }
    const mixedCount = eq.length - pureCount;
    const result = !eq.length
      ? 'No isolated equilibrium found'
      : eq.length === 1
        ? pureCount
          ? `(${eq[0].row}, ${eq[0].col})`
          : 'Mixed strategies'
        : `${eq.length} equilibria`;
    return {
      result,
      pureCount,
      mixedCount,
      rowDominant: dominant(R, C, (s, t) => A[s][t], rows),
      colDominant: dominant(C, R, (s, t) => B[t][s], cols),
      note: degenerate
        ? 'Some payoffs are tied or redundant, so further mixed equilibria may exist.'
        : null,
      equilibria: eq,
    };
  },
  examples: [
    {
      title: 'Battle of the sexes',
      inputs: {
        payoffs: game(
          ['Opera', 'Football'],
          ['Opera', 'Football'],
          [
            [3, 2, 0, 0],
            [0, 0, 2, 3],
          ],
        ),
      },
      outputs: {
        result: '3 equilibria',
        pureCount: 2,
        mixedCount: 1,
        equilibria: [
          { row: 'Opera', col: 'Opera' },
          { row: 'Football', col: 'Football' },
          {
            row: 'Opera 60.0%, Football 40.0%',
            col: 'Opera 40.0%, Football 60.0%',
            rowPay: 1.2,
            colPay: 1.2,
          },
        ],
      },
    },
    {
      title: 'Prisoner’s dilemma',
      inputs: {
        payoffs: game(
          ['Cooperate', 'Defect'],
          ['Cooperate', 'Defect'],
          [
            [3, 3, 0, 5],
            [5, 0, 1, 1],
          ],
        ),
      },
      outputs: {
        result: '(Defect, Defect)',
        rowDominant: 'Defect',
        colDominant: 'Defect',
        mixedCount: 0,
      },
    },
    {
      title: 'Matching pennies',
      inputs: {
        payoffs: game(
          ['Heads', 'Tails'],
          ['Heads', 'Tails'],
          [
            [1, -1, -1, 1],
            [-1, 1, 1, -1],
          ],
        ),
      },
      outputs: {
        result: 'Mixed strategies',
        equilibria: [{ row: 'Heads 50.0%, Tails 50.0%', rowPay: 0, colPay: 0 }],
      },
    },
    {
      title: 'Rock, paper, scissors',
      inputs: {
        payoffs: game(
          ['Rock', 'Paper', 'Scissors'],
          ['Rock', 'Paper', 'Scissors'],
          [
            [0, 0, -1, 1, 1, -1],
            [1, -1, 0, 0, -1, 1],
            [-1, 1, 1, -1, 0, 0],
          ],
        ),
      },
      outputs: {
        pureCount: 0,
        mixedCount: 1,
        equilibria: [{ row: 'Rock 33.3%, Paper 33.3%, Scissors 33.3%', rowPay: 0 }],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        payoffs: game(
          ['A', 'B'],
          ['C', 'D'],
          [
            [1, 1, 1, 1],
            [1, 1, 1, 1],
          ],
        ).map((c, i) => (i === 3 ? { ...c, col: 'C' } : c)),
      },
      message: 'appears twice',
    },
  ],
});

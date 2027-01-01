import { check, defineFormula, f } from 'formulast';
import { alpha, out, value } from '../_shared/common';
import { fSf } from '../_shared/dist';
import { maybe, nist } from '../_shared/inference';

/** Weighted residual sum of squares of y on the columns of X, by modified Gram–Schmidt. */
function rss(X: number[][], y: number[], w: number[]): number {
  const sw = w.map(Math.sqrt);
  const r = y.map((v, i) => v * sw[i]);
  const basis: number[][] = [];
  const strip = (v: number[]) => {
    for (const q of basis) {
      let d = 0;
      for (let i = 0; i < v.length; i++) d += q[i] * v[i];
      for (let i = 0; i < v.length; i++) v[i] -= d * q[i];
    }
  };
  for (let j = 0; j < X[0].length; j++) {
    const v = X.map((row, i) => row[j] * sw[i]);
    strip(v);
    const len = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    if (len > 1e-10) basis.push(v.map((x) => x / len));
  }
  strip(r);
  return r.reduce((s, x) => s + x * x, 0);
}

/** Sum-to-zero contrast columns for level i of m. */
const contrast = (i: number, m: number) =>
  Array.from({ length: m - 1 }, (_, j) => (i === m - 1 ? -1 : i === j ? 1 : 0));

const cells = (spec: [string, string, number[]][]) =>
  spec.flatMap(([a, b, xs]) => xs.map((y) => ({ a, b, y })));

const unbalanced = cells([
  ['Online', 'Morning', [72, 75, 70, 78]],
  ['Online', 'Evening', [68, 71, 66]],
  ['In person', 'Morning', [80, 77]],
  ['In person', 'Evening', [79, 83, 81, 85, 80]],
]);

export default defineFormula({
  title: 'Two-way ANOVA',
  summary: 'Tests the separate and combined effects of two factors on a measurement.',
  about:
    'Enter one row per observation with its level of each factor and the measured value. The analysis tests each factor’s main effect and their interaction, which asks whether the effect of one factor depends on the other. When the interaction is significant, read the main effects with care. Every combination of levels needs data, and at least one needs repeats. With equal counts per cell all methods agree. With unequal counts, Type II sums of squares test each main effect after the other, and Type III tests each effect after all others using sum-to-zero coding. Observations should be independent with similar spread in each cell.',
  tags: [
    'two way anova',
    'factorial anova',
    'interaction effect',
    'analysis of variance',
    'main effect',
    'type iii',
    'f test',
    'hypothesis test',
    'do two factors interact',
  ],
  equation:
    'y = μ + αᵢ + βⱼ + (αβ)ᵢⱼ + ε\nF = (SS_effect ÷ df_effect) ÷ (SS_error ÷ df_error)\ndf: a − 1, b − 1, (a − 1)(b − 1), N − ab\npartial η² = SS_effect ÷ (SS_effect + SS_error)',
  sources: [
    nist('7.4.3.7 Two-Way Crossed ANOVA', 'prc/section4/prc437'),
    {
      title:
        'Ø. Langsrud, ANOVA for unbalanced data: Use Type II instead of Type III sums of squares, Statistics and Computing 13 (2003)',
    },
  ],
  inputs: {
    data: f.table({
      label: 'Observations',
      columns: {
        a: f.text({ label: 'Factor A', maxLength: 40 }),
        b: f.text({ label: 'Factor B', maxLength: 40 }),
        y: value('Value'),
      },
      min: 5,
      max: 500,
    }),
    type: f.choice({
      label: 'Sums of squares for unequal cells',
      default: 'II',
      advanced: true,
      options: { II: 'Type II', III: 'Type III' },
    }),
    alpha,
  },
  outputs: {
    conclusion: f.text({ label: 'Conclusion' }),
    pA: out('p-value, factor A'),
    pB: out('p-value, factor B'),
    pInteraction: out('p-value, interaction'),
    table: f.table({
      label: 'ANOVA table',
      columns: {
        source: f.text({ label: 'Source' }),
        ss: out('Sum of squares'),
        df: f.integer({ label: 'df' }),
        ms: out('Mean square'),
        f: maybe('F'),
        p: maybe('p-value'),
        eta: maybe('Partial η²'),
      },
    }),
    means: f.table({
      label: 'Cell means',
      columns: {
        a: f.text({ label: 'A' }),
        b: f.text({ label: 'B' }),
        n: f.integer({ label: 'n' }),
        mean: out('Mean'),
      },
    }),
  },
  compute: ({ data, type, alpha }) => {
    const A: string[] = [];
    const B: string[] = [];
    const ia = new Map<string, number>();
    const ib = new Map<string, number>();
    const idx = (m: Map<string, number>, l: string[], s: string) => {
      const t = s.trim();
      check(t, 'Give every row a level for both factors.', 'data');
      if (!m.has(t)) {
        m.set(t, l.length);
        l.push(t);
      }
      return m.get(t)!;
    };
    const rows = data.map((r) => ({ i: idx(ia, A, r.a), j: idx(ib, B, r.b), y: r.y }));
    const a = A.length;
    const b = B.length;
    check(a >= 2 && b >= 2, 'Each factor needs at least two levels.', 'data');
    check(a * b <= 24, 'Use at most 24 combinations of levels.', 'data');
    const N = rows.length;
    const dfE = N - a * b;
    check(dfE > 0, 'Add repeated observations in at least one combination.', 'data');
    let grand = 0;
    for (const r of rows) grand += r.y / N;
    const n = new Array<number>(a * b).fill(0);
    const m = new Array<number>(a * b).fill(0);
    for (const r of rows) {
      n[r.i * b + r.j]++;
      m[r.i * b + r.j] += r.y - grand;
    }
    for (let c = 0; c < a * b; c++) {
      check(
        n[c] > 0,
        `No observations for ${A[Math.floor(c / b)]} with ${B[c % b]}. Every combination needs data.`,
        'data',
      );
      m[c] /= n[c];
    }
    let sse = 0;
    for (const r of rows) sse += (r.y - grand - m[r.i * b + r.j]) ** 2;
    let ssc = 0;
    for (let c = 0; c < a * b; c++) ssc += n[c] * m[c] ** 2;
    check(
      sse > N * (Math.abs(grand) * 1e-13) ** 2 && sse > 1e-20 * ssc,
      'Repeated values within cells must vary.',
      'data',
    );

    const X = m.map((_, c) => {
      const ca = contrast(Math.floor(c / b), a);
      const cb = contrast(c % b, b);
      return { ca, cb, cab: ca.flatMap((u) => cb.map((v) => u * v)) };
    });
    const fit = (useA: boolean, useB: boolean, useAB: boolean) =>
      rss(
        X.map((x) => [1, ...(useA ? x.ca : []), ...(useB ? x.cb : []), ...(useAB ? x.cab : [])]),
        m,
        n,
      );
    const additive = fit(true, true, false);
    const ssA = type === 'II' ? fit(false, true, false) - additive : fit(false, true, true);
    const ssB = type === 'II' ? fit(true, false, false) - additive : fit(true, false, true);
    const mse = sse / dfE;
    const row = (source: string, raw: number, df: number) => {
      const ss = raw > 1e-12 * (ssc + sse) ? raw : 0;
      const F = ss / df / mse;
      return { source, ss, df, ms: ss / df, f: F, p: fSf(F, df, dfE), eta: ss / (ss + sse) };
    };
    const effects = [
      row('Factor A', ssA, a - 1),
      row('Factor B', ssB, b - 1),
      row('A × B', additive, (a - 1) * (b - 1)),
    ];
    const hits = effects
      .filter((e) => e.p < alpha)
      .map((e) =>
        e.source === 'A × B'
          ? 'interaction'
          : e.source.toLowerCase().replace(/.$/, (c) => c.toUpperCase()),
      );
    return {
      conclusion: hits.length
        ? `Significant at α = ${alpha}: ${hits.join(', ')}`
        : `No effect significant at α = ${alpha}`,
      pA: effects[0].p,
      pB: effects[1].p,
      pInteraction: effects[2].p,
      table: [
        ...effects,
        { source: 'Residual', ss: sse, df: dfE, ms: mse, f: null, p: null, eta: null },
      ],
      means: m.map((v, c) => ({ a: A[Math.floor(c / b)], b: B[c % b], n: n[c], mean: v + grand })),
    };
  },
  examples: [
    {
      title: 'Fertilizer and watering',
      inputs: {
        data: cells([
          ['None', 'Low', [20, 22, 21]],
          ['None', 'High', [24, 25, 23]],
          ['Organic', 'Low', [23, 25, 24]],
          ['Organic', 'High', [30, 32, 29]],
          ['Synthetic', 'Low', [25, 24, 27]],
          ['Synthetic', 'High', [34, 36, 35]],
        ]),
      },
      outputs: {
        pA: 4.719043993e-7,
        table: [
          { ss: 179.1111111, df: 2, f: 62, p: 4.719043993e-7 },
          { ss: 180.5, df: 1, f: 124.9615385, p: 1.061163461e-7 },
          { ss: 33.33333333, df: 2, f: 11.53846154, p: 0.001603092322 },
          { ss: 17.33333333, df: 12 },
        ],
      },
    },
    {
      title: 'Unequal cells, Type II',
      inputs: { data: unbalanced },
      outputs: {
        pA: 9.211450707e-5,
        table: [
          { ss: 303.5719697, df: 1, f: 39.36528676, p: 9.211450707e-5 },
          { ss: 7.506493506, df: 1, f: 0.9733944465, p: 0.3471047073 },
          { ss: 56.51969697, df: 1, f: 7.329115665, p: 0.02203800076 },
          { ss: 77.11666667, df: 10 },
        ],
      },
    },
    {
      title: 'Unequal cells, Type III',
      inputs: { data: unbalanced, type: 'III' },
      outputs: {
        pA: 0.0001910803373,
        table: [
          { ss: 252.9352814, df: 1, f: 32.79904232, p: 0.0001910803373 },
          { ss: 4.182034632, df: 1, f: 0.5422997145, p: 0.4784005867 },
          { ss: 56.51969697, df: 1, f: 7.329115665, p: 0.02203800076 },
          { ss: 77.11666667, df: 10 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        data: cells([
          ['x', 'p', [1, 2]],
          ['x', 'q', [2, 3]],
          ['y', 'p', [3, 4]],
        ]),
      },
      message: 'Every combination',
    },
  ],
});

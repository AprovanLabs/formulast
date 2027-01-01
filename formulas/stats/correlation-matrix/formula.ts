import { check, defineFormula, f, mean } from 'formulast';
import {
  type Column,
  completeRows,
  listing,
  maybe,
  moments,
  noiseGrid,
  noStray,
  readColumns,
  sheet,
} from '../_shared/w3-stats-data';
import { adjust, correlate, type Pair, series, similarOrder } from './correlate';

const ROWS = 1000;
const COLS = 12;
/** Most values compared across all pairs, which keeps a run inside its budget. */
const WORK = { pearson: 30000, spearman: 30000, kendall: 20000 };

const park = sheet(`
Temp,Rain,Visitors,Sales,Wait
14,9,430,299,4
22,6,920,566,5.1
27,2,1080,596,6.5
18,4,850,506,4
30,0,1350,889,6.7
25,1,1120,578,6.2
12,10,280,265,4.2
20,10,760,486,6.4
28,1,1240,706,5.4
16,6,730,555,4
23,6,850,587,6.2
31,2,1310,726,4.8
19,7,730,463,4.4
26,0,1120,713,6.4
15,8,750,424,6.5
24,6,950,632,6.6
`);

const survey = sheet(`
Team,Tenure,Training,Rating,Absences
East,2,10,3,5
West,5,24,4,3
East,1,8,2,6
North,8,30,5,
West,3,12,3,4
North,6,,4,2
East,4,18,3,5
West,7,20,5,1
North,2,16,4,4
East,9,28,5,2
`);

const probe = (rows: number, cols: number, holes: boolean) => {
  const g = noiseGrid(rows, cols);
  if (holes)
    g.rows.forEach((r, i) => {
      r[i % cols] = null;
    });
  return g;
};

export default defineFormula({
  title: 'Correlation matrix',
  summary: 'Measures how every pair of columns in a table moves together and shades the results.',
  about:
    'Paste a table with one variable per column to see which pairs rise or fall together. Pearson’s r measures straight-line association. Spearman’s ρ and Kendall’s τ-b use ranks, so they resist outliers and catch curved trends; tied values share their average rank. P-values are two-sided: a t test for Pearson and Spearman, and for Kendall an exact test up to 33 untied pairs or else a normal approximation corrected for ties. Testing many pairs turns up chance findings, so p-values are adjusted by Holm’s method unless you choose another. Text columns and constant columns are left out, true and false count as 1 and 0, and blanks or NA count as missing. Each pair needs at least three shared rows. Correlation alone doesn’t show cause.',
  tags: [
    'correlation heatmap',
    'pairwise correlation',
    'correlogram',
    'pearson',
    'spearman',
    'kendall tau',
    'multicollinearity',
    'which columns are correlated',
    'how related are my variables',
  ],
  equation:
    'r = Σ(x − x̄)(y − ȳ) ÷ √(Σ(x − x̄)² Σ(y − ȳ)²)\nt = r √((n − 2) ÷ (1 − r²))\nρ = r of the average ranks\nτ-b = (C − D) ÷ √((n₀ − n₁)(n₀ − n₂))',
  sources: [
    {
      title: 'M. G. Kendall, The treatment of ties in ranking problems, Biometrika (1945)',
      url: 'https://doi.org/10.1093/biomet/33.3.239',
    },
    {
      title: 'S. Holm, A simple sequentially rejective multiple test procedure (1979)',
      url: 'https://www.jstor.org/stable/4615733',
    },
    {
      title: 'Y. Benjamini and Y. Hochberg, Controlling the false discovery rate (1995)',
      url: 'https://doi.org/10.1111/j.2517-6161.1995.tb02031.x',
    },
  ],
  inputs: {
    data: f.grid({
      label: 'Data',
      help: 'One variable per column and one observation per row. Paste from a spreadsheet or open a CSV file.',
      min: 3,
      max: ROWS,
      minColumns: 2,
      maxColumns: COLS,
    }),
    method: f.choice({
      label: 'Method',
      default: 'pearson',
      options: {
        pearson: 'Pearson (linear)',
        spearman: 'Spearman (ranks)',
        kendall: 'Kendall (ranks, small samples)',
      },
    }),
    order: f.choice({
      label: 'Order of columns',
      default: 'given',
      options: { given: 'As entered', similar: 'Related columns together' },
    }),
    missing: f.choice({
      label: 'Missing values',
      default: 'pairwise',
      advanced: true,
      options: {
        pairwise: 'Use every row each pair shares',
        complete: 'Use only complete rows',
      },
    }),
    adjustment: f.choice({
      label: 'Adjustment for many tests',
      default: 'holm',
      advanced: true,
      options: {
        holm: 'Holm',
        bonferroni: 'Bonferroni',
        bh: 'Benjamini–Hochberg (false discovery)',
        none: 'None',
      },
    }),
    alpha: f.number({
      label: 'Significance level (α)',
      min: 0.0001,
      max: 0.5,
      default: 0.05,
      advanced: true,
    }),
  },
  outputs: {
    strongest: f.number({
      label: 'Strongest correlation',
      decimals: 3,
      follows: {
        method: {
          spearman: { label: 'Strongest rank correlation (ρ)' },
          kendall: { label: 'Strongest rank correlation (τ)' },
        },
      },
    }),
    strongestPair: f.text({ label: 'Strongest pair' }),
    significant: f.integer({ label: 'Significant pairs' }),
    tested: f.integer({ label: 'Pairs tested' }),
    average: f.number({ label: 'Average absolute correlation', decimals: 3 }),
    rowsUsed: f.integer({
      label: 'Rows',
      follows: { missing: { complete: { label: 'Complete rows used' } } },
    }),
    skipped: f.optional(f.text({ label: 'Columns left out' })),
    matrix: f.grid({
      label: 'Correlation matrix',
      labels: true,
      of: f.optional(f.number({ label: 'Correlation', decimals: 2 })),
    }),
    pairs: f.table({
      label: 'Pairs, strongest first',
      columns: {
        first: f.text({ label: 'Column' }),
        second: f.text({ label: 'With' }),
        r: f.optional(f.number({ label: 'Correlation', decimals: 3 })),
        p: maybe('p-value'),
        adjusted: maybe('Adjusted p'),
        n: f.integer({ label: 'Rows' }),
      },
    }),
  },
  chart: {
    type: 'heatmap',
    table: 'matrix',
    title: 'Correlation heatmap',
    center: 0,
    range: [-1, 1],
  },
  compute: ({ data, method, order, missing, adjustment, alpha }) => {
    const skipped: string[] = [];
    let cols: Column[] = [];
    for (const c of readColumns(data, 'data')) {
      noStray(c, 'data');
      if (c.kind === 'number') cols.push(c);
      else skipped.push(`${c.name} (${c.kind === 'text' ? 'text' : 'empty'})`);
    }
    check(cols.length >= 2, 'Enter at least two columns of numbers.', 'data');

    let rows = data.rows.map((_, i) => i);
    if (missing === 'complete') {
      rows = completeRows(cols, data.rows.length);
      check(rows.length >= 3, 'Fewer than three rows are complete. Try using shared rows.', 'data');
    }
    const varies = (c: Column) => {
      const xs = rows.map((i) => c.numbers[i]).filter((v): v is number => v !== null);
      if (xs.length < 3) skipped.push(`${c.name} (too few values)`);
      else if (!moments(xs).ss) skipped.push(`${c.name} (constant)`);
      else return true;
      return false;
    };
    cols = cols.filter(varies);
    check(cols.length >= 2, 'At least two columns need three or more values that vary.', 'data');

    const k = cols.length;
    const compared = (k * (k - 1)) / 2;
    const most = Math.floor(WORK[method] / compared);
    check(
      rows.length <= most,
      `With ${k} columns this method handles up to ${most} rows. Remove some columns or rows.`,
      'data',
    );
    const ready = cols.map((c) =>
      series(
        rows.map((i) => c.numbers[i]),
        method,
      ),
    );
    const cache = new Map<number, number[]>();
    const m: (number | null)[][] = cols.map((_, i) => cols.map((_, j) => (i === j ? 1 : null)));
    const found: { i: number; j: number; n: number; pair: Pair | null }[] = [];
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const { n, pair } = correlate(ready[i], ready[j], method, cache);
        if (pair) m[i][j] = m[j][i] = pair.r;
        found.push({ i, j, n, pair });
      }
    const ok = found.filter((q) => q.pair);
    check(ok.length, 'No two columns share three or more rows with varying values.', 'data');
    const adj = adjust(
      ok.map((q) => q.pair!.p),
      adjustment,
    );
    const fixed = new Map(ok.map((q, i) => [q, adj[i]]));
    const size = (q: (typeof found)[number]) => (q.pair ? Math.abs(q.pair.r) : -1);
    const ranked = found.slice().sort((a, b) => size(b) - size(a));
    const top = ranked[0];
    const idx = order === 'similar' ? similarOrder(m) : cols.map((_, i) => i);
    const names = idx.map((i) => cols[i].name);
    return {
      strongest: top.pair!.r,
      strongestPair: `${cols[top.i].name} and ${cols[top.j].name}`,
      significant: adj.filter((p) => p < alpha).length,
      tested: ok.length,
      average: mean(ok.map(size)),
      rowsUsed: rows.length,
      skipped: listing(skipped),
      matrix: { columns: names, labels: names, rows: idx.map((i) => idx.map((j) => m[i][j])) },
      pairs: ranked.map((q) => ({
        first: cols[q.i].name,
        second: cols[q.j].name,
        r: q.pair?.r ?? null,
        p: q.pair?.p ?? null,
        adjusted: adjustment === 'none' ? null : (fixed.get(q) ?? null),
        n: q.n,
      })),
    };
  },
  checks: {
    'Matrix is symmetric and within −1 to 1': (o) =>
      o.matrix.rows.every((r, i) =>
        r.every((v, j) => v === o.matrix.rows[j][i] && (v === null || Math.abs(v) <= 1)),
      ),
    'Adjustment never lowers a p-value': (o) =>
      o.pairs.every((q) => q.adjusted === null || q.adjusted >= q.p! - 1e-12),
  },
  probes: [
    { data: probe(303, 12, false), method: 'kendall' },
    { data: probe(454, 12, true) },
    { data: probe(454, 12, true), method: 'spearman', order: 'similar' },
    { data: probe(ROWS, 5, true), method: 'kendall' },
  ],
  examples: [
    {
      title: 'Daily visitors at a park',
      inputs: { data: park },
      outputs: {
        strongest: 0.9512571041,
        strongestPair: 'Temp and Visitors',
        significant: 6,
        tested: 10,
        average: 0.7278451607,
        rowsUsed: 16,
        matrix: {
          columns: ['Temp', 'Rain', 'Visitors', 'Sales', 'Wait'],
          rows: [
            [1.0, -0.8340158087, 0.9512571041, 0.9093893167, 0.5343948895],
            [-0.8340158087, 1.0, -0.8911151816, -0.8388743846, -0.3465909553],
            [0.9512571041, -0.8911151816, 1.0, 0.9415334888, 0.521646724],
            [0.9093893167, -0.8388743846, 0.9415334888, 1.0, 0.5096337539],
            [0.5343948895, -0.3465909553, 0.521646724, 0.5096337539, 1.0],
          ],
        },
        pairs: [
          {
            first: 'Temp',
            second: 'Visitors',
            r: 0.9512571041,
            p: 1.540270034e-8,
            n: 16,
            adjusted: 1.540270034e-7,
          },
          {
            first: 'Visitors',
            second: 'Sales',
            r: 0.9415334888,
            p: 5.3609134e-8,
            n: 16,
            adjusted: 4.82482206e-7,
          },
          {
            first: 'Temp',
            second: 'Sales',
            r: 0.9093893167,
            p: 1.05528428e-6,
            n: 16,
            adjusted: 8.442274239e-6,
          },
          {
            first: 'Rain',
            second: 'Visitors',
            r: -0.8911151816,
            p: 3.632328038e-6,
            n: 16,
            adjusted: 2.542629626e-5,
          },
          {
            first: 'Rain',
            second: 'Sales',
            r: -0.8388743846,
            p: 4.882157977e-5,
            n: 16,
            adjusted: 0.0002929294786,
          },
          {
            first: 'Temp',
            second: 'Rain',
            r: -0.8340158087,
            p: 5.929271554e-5,
            n: 16,
            adjusted: 0.0002964635777,
          },
          {
            first: 'Temp',
            second: 'Wait',
            r: 0.5343948895,
            p: 0.03296508502,
            n: 16,
            adjusted: 0.1318603401,
          },
          {
            first: 'Visitors',
            second: 'Wait',
            r: 0.521646724,
            p: 0.03822714748,
            n: 16,
            adjusted: 0.1318603401,
          },
          {
            first: 'Sales',
            second: 'Wait',
            r: 0.5096337539,
            p: 0.0437428745,
            n: 16,
            adjusted: 0.1318603401,
          },
          {
            first: 'Rain',
            second: 'Wait',
            r: -0.3465909553,
            p: 0.1884703709,
            n: 16,
            adjusted: 0.1884703709,
          },
        ],
      },
    },
    {
      title: 'Survey ranks with gaps',
      inputs: { data: survey, method: 'spearman' },
      outputs: {
        strongest: 0.9372466978,
        strongestPair: 'Tenure and Training',
        significant: 6,
        tested: 6,
        average: 0.8850067525,
        rowsUsed: 10,
        matrix: {
          columns: ['Tenure', 'Training', 'Rating', 'Absences'],
          rows: [
            [1.0, 0.9372466978, 0.8711871219, -0.8813875827],
            [0.9372466978, 1.0, 0.8751233289, -0.8193365776],
            [0.8711871219, 0.8751233289, 1.0, -0.9257592057],
            [-0.8813875827, -0.8193365776, -0.9257592057, 1.0],
          ],
        },
        pairs: [
          {
            first: 'Tenure',
            second: 'Training',
            r: 0.9372466978,
            p: 0.0001916313423,
            n: 9,
            adjusted: 0.001149788054,
          },
          {
            first: 'Rating',
            second: 'Absences',
            r: -0.9257592057,
            p: 0.000341205046,
            n: 9,
            adjusted: 0.00170602523,
          },
          {
            first: 'Tenure',
            second: 'Absences',
            r: -0.8813875827,
            p: 0.001681969088,
            n: 9,
            adjusted: 0.005045907264,
          },
          {
            first: 'Training',
            second: 'Rating',
            r: 0.8751233289,
            p: 0.002001160672,
            n: 9,
            adjusted: 0.005045907264,
          },
          {
            first: 'Tenure',
            second: 'Rating',
            r: 0.8711871219,
            p: 0.001028142823,
            n: 10,
            adjusted: 0.00411257129,
          },
          {
            first: 'Training',
            second: 'Absences',
            r: -0.8193365776,
            p: 0.0128165019,
            n: 8,
            adjusted: 0.0128165019,
          },
        ],
        skipped: 'Team (text)',
      },
    },
    {
      title: 'Kendall on complete rows',
      inputs: { data: survey, method: 'kendall', missing: 'complete', adjustment: 'bh' },
      outputs: {
        strongest: -0.8996469021,
        strongestPair: 'Rating and Absences',
        significant: 6,
        tested: 6,
        average: 0.7652336654,
        rowsUsed: 8,
        matrix: {
          columns: ['Tenure', 'Training', 'Rating', 'Absences'],
          rows: [
            [1.0, 0.8365019126, 0.7223151185, -0.7171087883],
            [0.8365019126, 1.0, 0.7487048859, -0.667124385],
            [0.7223151185, 0.7487048859, 1.0, -0.8996469021],
            [-0.7171087883, -0.667124385, -0.8996469021, 1.0],
          ],
        },
        pairs: [
          {
            first: 'Rating',
            second: 'Absences',
            r: -0.8996469021,
            p: 0.003875165314,
            n: 8,
            adjusted: 0.0124102113,
          },
          {
            first: 'Tenure',
            second: 'Training',
            r: 0.8365019126,
            p: 0.004136737099,
            n: 8,
            adjusted: 0.0124102113,
          },
          {
            first: 'Training',
            second: 'Rating',
            r: 0.7487048859,
            p: 0.01390409715,
            n: 8,
            adjusted: 0.02274202456,
          },
          {
            first: 'Tenure',
            second: 'Rating',
            r: 0.7223151185,
            p: 0.01895168713,
            n: 8,
            adjusted: 0.02274202456,
          },
          {
            first: 'Tenure',
            second: 'Absences',
            r: -0.7171087883,
            p: 0.0161651995,
            n: 8,
            adjusted: 0.02274202456,
          },
          {
            first: 'Training',
            second: 'Absences',
            r: -0.667124385,
            p: 0.02370907646,
            n: 8,
            adjusted: 0.02370907646,
          },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { data: sheet('a,b\n1,5\n2,5\n3,5') },
      message: 'vary',
    },
  ],
});

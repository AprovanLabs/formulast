import { check, defineFormula, f, formatNumber } from 'formulast';
import { curve, trace } from './curve';

const num = (label: string) => f.number({ label, min: -1e15, max: 1e15 });
const pts = (...p: [number, number][]) => p.map(([x, y]) => ({ x, y }));
const steam = pts(
  [10, 1.228],
  [20, 2.339],
  [30, 4.247],
  [40, 7.385],
  [60, 19.95],
  [80, 47.41],
  [100, 101.42],
);
const wave = pts([0, 2], [1, 3], [2.5, 2.5], [4, 6], [5, 5.5]);
const tiers = pts([1, 12], [10, 10.5], [50, 9], [200, 7.5]);
const many = Array.from({ length: 300 }, (_, i) => ({ x: i * 1.5, y: Math.sin(i / 7) * 20 + i }));

export default defineFormula({
  title: 'Table interpolation',
  summary: 'Looks up values between the rows of a table with straight lines, splines, or steps.',
  about:
    'Enter known x and y pairs in any order and the x values you need. Linear joins neighbors with straight lines. The natural cubic spline is smooth but can overshoot between points. The monotone spline (PCHIP) is also smooth and stays within each pair of neighbors, which suits calibration curves and rising data. Step lookups hold the previous, next, or nearest value. Outside the table you can refuse, extend the end piece of the curve, hold the end value, or leave the answer blank. Step methods hold the end value either way. Extending a spline far past the data is unreliable. Each x may appear once, and the lookup runs along one axis.',
  tags: [
    'spline interpolation',
    'cubic spline',
    'pchip',
    'monotone interpolation',
    'lookup table',
    'extrapolation',
    'step interpolation',
    'calibration curve',
    'how to interpolate a table',
    'interpolate between values',
  ],
  equation:
    'Linear: y = y₀ + t (y₁ − y₀), t = (x − x₀) ÷ h\nCubic: y = (2t³ − 3t² + 1) y₀ + (t³ − 2t² + t) h m₀ + (3t² − 2t³) y₁ + (t³ − t²) h m₁',
  sources: [
    {
      title:
        'Fritsch and Carlson, Monotone Piecewise Cubic Interpolation, SIAM J. Numer. Anal. 17 (1980)',
    },
    { title: 'Moler, Numerical Computing with MATLAB, chapter 3: Interpolation' },
    { title: 'de Boor, A Practical Guide to Splines (1978)' },
  ],
  inputs: {
    points: f.table({
      label: 'Known points',
      min: 2,
      max: 300,
      columns: { x: num('x'), y: num('y') },
    }),
    queries: f.list({ label: 'Look up y at these x values', of: num('x'), min: 1, max: 300 }),
    method: f.choice({
      label: 'Method',
      options: {
        linear: 'Linear',
        pchip: 'Monotone spline (PCHIP)',
        spline: 'Natural cubic spline',
        previous: 'Step: hold previous value',
        next: 'Step: take next value',
        nearest: 'Step: nearest value',
      },
      default: 'linear',
    }),
    outside: f.choice({
      label: 'Outside the table',
      options: {
        refuse: 'Report an error',
        extend: 'Extend the curve',
        clamp: 'Hold the end value',
        blank: 'Leave blank',
      },
      default: 'refuse',
    }),
  },
  outputs: {
    first: f.optional(f.number({ label: 'y at the first x' })),
    found: f.integer({ label: 'Values found' }),
    beyond: f.integer({ label: 'Lookups outside the table' }),
    results: f.table({
      label: 'Looked-up values',
      max: 300,
      columns: {
        x: f.number({ label: 'x' }),
        y: f.optional(f.number({ label: 'y' })),
        slope: f.optional(f.number({ label: 'Slope' })),
        where: f.choice({
          label: 'Position',
          options: { inside: 'Inside', below: 'Below table', above: 'Above table' },
        }),
      },
    }),
    plot: f.hidden(
      f.table({
        label: 'Curve',
        max: 1000,
        columns: {
          x: f.number({ label: 'x' }),
          fit: f.optional(f.number({ label: 'Curve' })),
          known: f.optional(f.number({ label: 'Known' })),
          looked: f.optional(f.number({ label: 'Looked up' })),
        },
      }),
    ),
  },
  chart: {
    type: 'scatter',
    table: 'plot',
    x: 'x',
    y: ['known', 'looked'],
    trend: 'fit',
    title: 'Curve and lookups',
  },
  compute: ({ points, queries, method, outside }) => {
    const sorted = points.slice().sort((a, b) => a.x - b.x);
    const xs = sorted.map((p) => p.x);
    const ys = sorted.map((p) => p.y);
    const lo = xs[0];
    const hi = xs[xs.length - 1];
    for (let i = 1; i < xs.length; i++) {
      check(
        xs[i] !== xs[i - 1],
        `x = ${formatNumber(xs[i])} appears twice. Give each x one value.`,
        'points',
      );
      check(
        xs[i] - xs[i - 1] >= 1e-12 * (hi - lo) && xs[i] - xs[i - 1] >= 1e-100,
        'Two x values are too close together.',
        'points',
      );
    }
    const at = curve(xs, ys, method);
    let beyond = 0;
    let from = lo;
    let to = hi;
    const results = queries.map((x) => {
      const where = x < lo ? ('below' as const) : x > hi ? ('above' as const) : ('inside' as const);
      if (where === 'inside') return { x, ...at(x), where };
      beyond++;
      check(
        outside !== 'refuse',
        `x = ${formatNumber(x)} is outside the table, which runs from ${formatNumber(lo)} to ${formatNumber(hi)}. Change "Outside the table" to allow it.`,
        'queries',
      );
      if (outside === 'blank') return { x, y: null, slope: null, where };
      from = Math.min(from, x);
      to = Math.max(to, x);
      if (outside === 'clamp') return { x, y: x < lo ? ys[0] : ys[ys.length - 1], slope: 0, where };
      return { x, ...at(x), where };
    });
    const ok = (v: number | null) => v === null || Math.abs(v) < 1e100;
    check(
      results.every((r) => ok(r.y) && ok(r.slope)),
      'These values are too extreme to interpolate.',
    );

    const extend = outside === 'extend';
    const path = trace(xs, ys, method, (x) => at(x).y, extend ? from : lo, extend ? to : hi);
    if (!extend && from < lo) path.unshift([from, ys[0]]);
    if (!extend && to > hi) path.push([to, ys[ys.length - 1]]);
    const plot: { x: number; fit: number | null; known: number | null; looked: number | null }[] =
      [];
    // Dots ride on the curve's own rows so that there are few rows and the dots stay large.
    const rows = new Map<number, number>();
    for (const [x, y] of path) {
      if (!ok(y)) continue;
      if (!rows.has(x)) rows.set(x, plot.length);
      plot.push({ x, fit: y, known: null, looked: null });
    }
    const mark = (x: number, y: number, k: 'known' | 'looked') => {
      const i = rows.get(x);
      if (i !== undefined && plot[i][k] === null) plot[i][k] = y;
      else if (plot.length < 1000)
        plot.push({
          x,
          fit: null,
          known: k === 'known' ? y : null,
          looked: k === 'looked' ? y : null,
        });
    };
    for (let i = 0; i < xs.length; i++) mark(xs[i], ys[i], 'known');
    const hits = results.filter((r) => r.y !== null);
    const every = Math.max(1, Math.ceil(hits.length / 150));
    hits.forEach((r, i) => {
      if (i % every === 0) mark(r.x, r.y!, 'looked');
    });
    return { first: results[0].y, found: hits.length, beyond, results, plot };
  },
  checks: {
    'One row per lookup': (o, i) => o.results.length === i.queries.length,
    'Counts agree': (o) => o.found === o.results.filter((r) => r.y !== null).length,
    'Monotone spline stays between neighbors': (o, i) => {
      if (i.method !== 'pchip') return true;
      const s = i.points.slice().sort((a, b) => a.x - b.x);
      return o.results.every((r) => {
        if (r.where !== 'inside') return true;
        const k = s.findIndex((p) => p.x >= r.x);
        const a = s[Math.max(0, k - 1)].y;
        const b = s[k].y;
        const tol = 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
        return r.y! >= Math.min(a, b) - tol && r.y! <= Math.max(a, b) + tol;
      });
    },
  },
  probes: [
    { points: many, queries: many.map((p) => p.x + 0.7), method: 'spline', outside: 'extend' },
    { points: many, queries: many.map((p) => p.x + 0.7), method: 'previous', outside: 'clamp' },
  ],
  examples: [
    {
      title: 'Vapor pressure of water, °C to kPa',
      inputs: { points: steam, queries: [25, 37, 50, 72, 95], method: 'pchip' },
      outputs: {
        first: 3.171901116551181,
        found: 5,
        results: [
          { y: 3.171901116551181, slope: 0.19176531771235605 },
          { y: 6.263439248046888 },
          { y: 12.52131993162617 },
          { y: 34.15633832512344 },
          { y: 85.22564932835706, slope: 3.099971057214313 },
        ],
      },
    },
    {
      title: 'Straight lines between rows',
      inputs: { points: pts([20, 2.339], [30, 4.246], [40, 7.384]), queries: [24, 35] },
      outputs: { first: 3.1018, results: [{ y: 3.1018, slope: 0.1907 }, { y: 5.815 }] },
    },
    {
      title: 'Natural cubic spline',
      inputs: { points: wave, queries: [0.5, 1.7, 3, 4.5], method: 'spline' },
      outputs: {
        results: [
          { y: 2.6863970588235295 },
          { y: 2.562711982570806 },
          { y: 3.558061002178649 },
          { y: 6.048897058823529 },
        ],
      },
    },
    {
      title: 'Extending a spline past the ends',
      inputs: { points: wave, queries: [-0.5, 5.5], method: 'spline', outside: 'extend' },
      outputs: {
        beyond: 2,
        results: [
          { y: 1.3136029411764705, where: 'below' },
          { y: 4.951102941176471, where: 'above' },
        ],
      },
    },
    {
      title: 'Plateaus without overshoot',
      inputs: {
        points: pts([0, 0], [1, 0], [2, 1], [3, 4], [5, 4.5], [8, 4.5]),
        queries: [0.5, 1.5, 2.2, 4, 6],
        method: 'pchip',
      },
      outputs: {
        results: [
          { y: 0 },
          { y: 0.3125 },
          { y: 1.4876981132075477 },
          { y: 4.377358490566038 },
          { y: 4.5 },
        ],
      },
    },
    {
      title: 'Quantity price breaks',
      inputs: { points: tiers, queries: [25, 50, 500], method: 'previous', outside: 'clamp' },
      outputs: { first: 10.5, results: [{ y: 10.5 }, { y: 9 }, { y: 7.5, where: 'above' }] },
    },
    {
      title: 'Blanks outside the table',
      inputs: { points: tiers, queries: [0, 25, 120], method: 'next', outside: 'blank' },
      outputs: { first: null, found: 2, results: [{ y: null }, { y: 9 }, { y: 7.5 }] },
    },
  ],
  refusals: [
    { inputs: { points: wave, queries: [9] }, message: 'outside the table' },
    { inputs: { points: pts([1, 2], [1, 3]), queries: [1] }, message: 'appears twice' },
  ],
});

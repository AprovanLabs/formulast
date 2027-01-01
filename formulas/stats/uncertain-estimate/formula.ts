import { check, defineFormula, f } from 'formulast';
import { random } from 'formulast/lib/random';
import { normIsf } from 'formulast/lib/stats';
import { nameInput, namesOf } from '../_shared/w2-models-expr';
import {
  at,
  distribution,
  type Input,
  model,
  normalTable,
  pearson,
  ranks,
  SHAPES,
  type Shape,
  strata,
} from './model';

const BIG = 1e15;
const LIMIT = 1e100;
const MOST = 2500;
/** Work allowed per simulation, in evaluation steps. */
const WORK = 30000;
const RANKED = 1000;
const PCTS = [1, 5, 10, 25, 50, 75, 90, 95, 99];

const num = (label: string) => f.number({ label, min: -BIG, max: BIG });
const row = (name: string, shape: Shape, low: number, high?: number, likely?: number) => ({
  name,
  shape,
  low,
  ...(high === undefined ? {} : { high }),
  ...(likely === undefined ? {} : { likely }),
});
const ok = (v: number) => Math.abs(v) < LIMIT;

type Bin = { x: number; share: number; base: number | null; middle: number | null };

/** A histogram drawn as a stepped outline, with the middle 90% marked for shading. */
function outline(s: Float64Array): Bin[] {
  const lo = s[0];
  const hi = s[s.length - 1];
  if (hi === lo) return [];
  const distinct: number[] = [];
  const counts: number[] = [];
  for (let i = 0; i < s.length && distinct.length <= 20; i++) {
    if (i && s[i] === s[i - 1]) counts[counts.length - 1]++;
    else {
      distinct.push(s[i]);
      counts.push(1);
    }
  }
  const [p5, p95] = [at(s, 0.05), at(s, 0.95)];
  const out: Bin[] = [];
  const bar = (a: number, b: number, share: number, mid: boolean) => {
    for (const x of [a, b])
      out.push({ x, share, base: mid ? 0 : null, middle: mid ? share : null });
  };
  if (distinct.length <= 20) {
    let gap = hi - lo;
    for (let i = 1; i < distinct.length; i++) gap = Math.min(gap, distinct[i] - distinct[i - 1]);
    const w = gap * 0.3;
    distinct.forEach((v, i) => {
      bar(v - w, v - w, 0, false);
      bar(v - w, v + w, (100 * counts[i]) / s.length, v >= p5 && v <= p95);
      bar(v + w, v + w, 0, false);
    });
    return out;
  }
  // Long tails would squeeze the body, so the outer half percent on each side is left off the chart.
  let a = at(s, 0.005);
  let b = at(s, 0.995);
  if (b <= a) [a, b] = [lo, hi];
  const bins = s.length < 1000 ? 20 : 25;
  const w = (b - a) / bins;
  const n = new Array<number>(bins).fill(0);
  for (let i = 0; i < s.length; i++)
    if (s[i] >= a && s[i] <= b) n[Math.min(bins - 1, Math.floor((s[i] - a) / w))]++;
  bar(a, a, 0, false);
  n.forEach((c, i) => {
    const mid = a + (i + 0.5) * w;
    bar(a + i * w, a + (i + 1) * w, (100 * c) / s.length, mid >= p5 && mid <= p95);
  });
  bar(b, b, 0, false);
  return out;
}

const shapes = Object.keys(SHAPES) as Shape[];
const many = Array.from({ length: 12 }, (_, i) =>
  row(`v${i}`, shapes[i % 7], 10 + i, 40 + i, 20 + i),
);

export default defineFormula({
  title: 'Uncertain estimate',
  summary: 'Simulates the range of outcomes of a formula whose inputs are uncertain ranges.',
  about:
    'Give each input a range and combine them in a formula. For Normal and Lognormal, low and high bound the middle 90% of outcomes by default, so 1 in 10 falls outside. For Uniform, Triangle, PERT, and Integers they are hard limits. For Chance %, put a percentage under Low to get 1 or 0. Fixed uses Low alone. Inputs are drawn independently, and reusing a name reuses the same draw. Name intermediate steps on their own lines. Sensitivity ranks inputs by rank correlation with the result and shows the result with one input moved to its 5th or 95th percentile. Stratified sampling makes up to 2,500 runs, fewer for long formulas. The answer is only as good as your ranges.',
  tags: [
    'monte carlo simulation',
    'guesstimate',
    'fermi estimate',
    'range estimate',
    'risk analysis',
    'sensitivity analysis',
    'what are the odds',
    'chance of exceeding a value',
    'estimate with uncertainty',
  ],
  equation:
    'Normal: μ = (low + high) ÷ 2, σ = (high − low) ÷ (2z)\nLognormal: μ = ln √(low·high), σ = ln(high ÷ low) ÷ (2z)\nz = 1.645 for a 90% range\nPERT: Beta(1 + 4(m − low) ÷ w, 1 + 4(high − m) ÷ w)',
  sources: [
    { title: 'Guesstimate documentation', url: 'https://docs.getguesstimate.com/' },
    {
      title: 'JCGM 101:2008, Propagation of distributions using a Monte Carlo method',
      url: 'https://www.bipm.org/en/committees/jc/jcgm/publications',
    },
    {
      title:
        'McKay, Beckman, and Conover, A Comparison of Three Methods for Selecting Values of Input Variables, Technometrics 21 (1979)',
    },
    { title: 'Vose, Risk Analysis: A Quantitative Guide, 3rd ed. (2008)' },
  ],
  inputs: {
    estimates: f.table({
      label: 'Inputs',
      help: 'Normal and Lognormal: low to high spans the middle 90% by default. Others: hard limits. Chance %: a percentage under Low. Most likely is for Triangle and PERT.',
      min: 1,
      max: 12,
      columns: {
        name: nameInput(),
        shape: f.choice({ label: 'Shape', options: SHAPES, default: 'normal' }),
        low: num('Low'),
        high: f.optional(num('High')),
        likely: f.optional(num('Most likely')),
      },
    }),
    formula: f.text({
      label: 'Formula',
      multiline: true,
      maxLength: 1000,
      help: 'Combine the names above. Earlier lines can name steps, as in cost = units * price. The last line is the result.',
    }),
    threshold: f.optional(
      f.number({
        label: 'Threshold',
        min: -BIG,
        max: BIG,
        help: 'Find the chance that the result lands above or below this value.',
      }),
    ),
    seed: f.seed(),
    level: f.choice({
      label: 'Normal and lognormal ranges cover',
      options: { p80: 'Middle 80%', p90: 'Middle 90%', p95: 'Middle 95%', p98: 'Middle 98%' },
      default: 'p90',
      advanced: true,
    }),
  },
  outputs: {
    median: f.number({ label: 'Median outcome' }),
    p5: f.number({ label: '5th percentile' }),
    p95: f.number({ label: '95th percentile' }),
    above: f.optional(f.percent({ label: 'Chance above threshold', decimals: 1 })),
    below: f.optional(f.percent({ label: 'Chance below threshold', decimals: 1 })),
    mean: f.number({ label: 'Mean' }),
    deviation: f.number({ label: 'Standard deviation' }),
    runs: f.integer({ label: 'Simulation runs' }),
    skipped: f.optional(f.integer({ label: 'Runs skipped with no finite result' })),
    sensitivity: f.table({
      label: 'What drives the result',
      columns: {
        name: f.text({ label: 'Input' }),
        correlation: f.number({ label: 'Rank correlation', decimals: 2 }),
        atLow: f.optional(f.number({ label: 'At input P5' })),
        atHigh: f.optional(f.number({ label: 'At input P95' })),
      },
    }),
    percentiles: f.table({
      label: 'Percentiles',
      columns: {
        percentile: f.percent({ label: 'Percentile' }),
        value: f.number({ label: 'Value' }),
      },
    }),
    readings: f.table({
      label: 'How your ranges were read',
      columns: {
        name: f.text({ label: 'Input' }),
        reading: f.text({ label: 'Meaning' }),
      },
    }),
    distribution: f.hidden(
      f.table({
        label: 'Distribution',
        columns: {
          x: f.number({ label: 'Outcome' }),
          share: f.percent({ label: 'Share of runs per bin' }),
          base: f.optional(f.percent({ label: '5th' })),
          middle: f.optional(f.percent({ label: '95th percentile' })),
        },
      }),
    ),
    marker: f.hidden(f.optional(f.number({ label: 'Threshold on chart' }))),
  },
  chart: {
    type: 'band',
    table: 'distribution',
    x: 'x',
    y: ['share'],
    bands: [['base', 'middle']],
    lines: [{ x: 'marker', label: 'Threshold' }],
    title: 'Distribution of outcomes',
  },
  compute: ({ estimates, formula, threshold, seed, level }) => {
    const names = [...namesOf(estimates, 'estimates').keys()];
    const pct = level.slice(1);
    const z = normIsf((100 - Number(pct)) / 200);
    const m = model(formula, names);
    let g: ((p: number) => number) | undefined;
    const dists = estimates.map((e: Input, i) =>
      distribution({ ...e, name: names[i] }, z, pct, () => (g ??= normalTable(MOST))),
    );
    const live = names.map((_, i) => i).filter((i) => dists[i].varies && m.used.has(names[i]));
    const total = Math.min(MOST, Math.floor(WORK / (m.cost + 1.5 * live.length)));
    check(
      total >= 400,
      'This formula is too long to simulate. Shorten it or use fewer inputs.',
      'formula',
    );

    const r = random(seed);
    const env: Record<string, number> = Object.create(null);
    names.forEach((n, i) => {
      if (!dists[i].varies) env[n] = dists[i].at(0.5);
    });
    const draws = live.map((i) => strata(r, total).map(dists[i].at));
    const ys = new Float64Array(total);
    let n = 0;
    for (let k = 0; k < total; k++) {
      for (let j = 0; j < live.length; j++) {
        const v = draws[j][k];
        env[names[live[j]]] = v;
        draws[j][n] = v;
      }
      const y = m.run(env);
      if (ok(y)) ys[n++] = y;
    }
    check(
      n >= total / 2,
      'The formula has no finite result in most runs. Check for division by zero or roots of negative numbers.',
      'formula',
    );
    const s = ys.slice(0, n).sort();
    let sum = 0;
    for (let i = 0; i < n; i++) sum += s[i];
    const mean = sum / n;
    let ss = 0;
    for (let i = 0; i < n; i++) ss += (s[i] - mean) ** 2;

    const count = (test: (v: number) => boolean) => {
      let c = 0;
      for (let i = 0; i < n; i++) if (test(s[i])) c++;
      return (100 * c) / n;
    };

    const flat = s[0] === s[n - 1];
    const cut = Math.min(n, RANKED);
    const yr = flat ? new Float64Array(0) : ranks(ys.subarray(0, cut));
    live.forEach((i) => {
      env[names[i]] = dists[i].at(0.5);
    });
    const swing = (i: number, p: number) => {
      env[names[i]] = dists[i].at(p);
      const y = m.run(env);
      env[names[i]] = dists[i].at(0.5);
      return ok(y) ? y : null;
    };
    const sensitivity = live
      .map((i, j) => ({
        name: names[i],
        correlation: flat ? 0 : pearson(ranks(draws[j].subarray(0, cut)), yr),
        atLow: swing(i, 0.05),
        atHigh: swing(i, 0.95),
      }))
      .sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));

    const chart = outline(s);
    let marker: number | null = null;
    if (threshold !== null && chart.length) {
      const a = chart[0].x;
      const b = chart[chart.length - 1].x;
      // A far-off threshold would flatten the chart.
      if (threshold > a - (b - a) / 2 && threshold < b + (b - a) / 2) marker = threshold;
    }
    return {
      median: at(s, 0.5),
      p5: at(s, 0.05),
      p95: at(s, 0.95),
      above: threshold === null ? null : count((v) => v > threshold),
      below: threshold === null ? null : count((v) => v < threshold),
      mean,
      deviation: flat ? 0 : Math.sqrt(ss / (n - 1)),
      runs: n,
      skipped: n < total ? total - n : null,
      sensitivity,
      percentiles: PCTS.map((p) => ({ percentile: p, value: at(s, p / 100) })),
      readings: dists.map((d, i) => ({
        name: names[i],
        reading: m.used.has(names[i]) ? d.reading : `${d.reading}. Not used in the formula`,
      })),
      distribution: chart,
      marker,
    };
  },
  checks: {
    'Percentiles rise': (o) =>
      o.percentiles.every((p, i) => !i || p.value >= o.percentiles[i - 1].value),
    'Chances fit in 100%': (o, i) =>
      i.threshold === null ? o.above === null : o.above! + o.below! <= 100 + 1e-9,
    'Enough runs': (o) => o.runs >= 200,
  },
  probes: [
    { estimates: many, formula: many.map((v) => v.name).join('+') },
    {
      estimates: many.map((v) => ({ ...v, shape: 'pert' as const })),
      formula: `${many.map((v) => v.name).join('+')}`,
    },
    {
      estimates: many,
      formula: many.map((v) => `sqrt(${v.name})`).join('+'),
    },
  ],
  examples: [
    {
      title: 'Profit from a weekend food stall',
      inputs: {
        estimates: [
          row('visitors', 'lognormal', 800, 2000),
          row('buyers', 'triangular', 0.1, 0.25, 0.15),
          row('margin', 'normal', 4, 6),
          row('fee', 'fixed', 700),
        ],
        formula: 'sales = visitors * buyers\nsales * margin - fee',
        threshold: 0,
      },
      outputs: { median: 329, mean: 396 },
      tolerance: 30,
    },
    {
      title: 'Fixed inputs give an exact answer',
      inputs: {
        estimates: [row('hours', 'fixed', 120), row('rate', 'uniform', 85, 85)],
        formula: 'hours * rate',
        threshold: 10000,
      },
      outputs: {
        median: 10200,
        p5: 10200,
        p95: 10200,
        mean: 10200,
        deviation: 0,
        above: 100,
        below: 0,
      },
    },
    {
      title: 'Project length from three-point guesses',
      inputs: {
        estimates: [
          row('design', 'pert', 3, 10, 5),
          row('build', 'pert', 10, 30, 15),
          row('test', 'triangular', 2, 8, 4),
        ],
        formula: 'design + build + test',
        threshold: 30,
      },
      outputs: { mean: 26.84, median: 26.52, deviation: 3.98 },
      tolerance: 0.5,
    },
    {
      title: 'Two dice',
      inputs: {
        estimates: [row('a', 'integer', 1, 6), row('b', 'integer', 1, 6)],
        formula: 'a + b',
        threshold: 9,
      },
      outputs: { median: 7, mean: 7, above: 16.667 },
      tolerance: 2.5,
    },
    {
      title: 'A risky repair, 95% ranges',
      inputs: {
        estimates: [
          row('repair', 'lognormal', 400, 1500),
          row('hidden', 'chance', 30),
          row('extra', 'uniform', 500, 2500),
        ],
        formula: 'repair + hidden * extra',
        threshold: 2000,
        level: 'p95',
      },
      outputs: { mean: 1270, median: 936 },
      tolerance: 80,
    },
  ],
  refusals: [
    { inputs: { estimates: [row('a', 'normal', 5, 1)], formula: 'a' }, message: 'below the low' },
    { inputs: { estimates: [row('a', 'lognormal', 0, 10)], formula: 'a' }, message: 'above zero' },
    {
      inputs: { estimates: [row('a', 'normal', 1, 2)], formula: 'a + b' },
      message: 'Unknown name',
    },
  ],
});

import { check, defineFormula, f, formatNumber } from 'formulast';
import { compare, post } from './beta';

const MAX_V = 8;
const MAX_N = 10000000;

const pct = (label: string, decimals = 2, help?: string) => f.percent({ label, decimals, help });
const pts = (label: string, help?: string) =>
  f.percent({
    label,
    decimals: 3,
    help: help ?? 'Absolute difference in rate, in percentage points.',
  });

/** Loss in percentage points, without dust below the resolution of the integration. */
const lossPts = (v: number) => (v < 1e-10 ? 0 : v * 100);

const chanceText = (p: number) =>
  p > 0.9995 && p < 1
    ? '>99.9%'
    : p < 0.0005
      ? '<0.1%'
      : `${formatNumber(p * 100, { decimals: 1 })}%`;

const many = (make: (i: number) => [number, number]) =>
  Array.from({ length: MAX_V }, (_, i) => {
    const [visitors, conversions] = make(i);
    return { name: `V${i}`, visitors, conversions };
  });

export default defineFormula({
  title: 'Bayesian A/B test',
  summary:
    'Finds the chance that each variant in an A/B test is best, with expected loss, credible intervals, and lift.',
  about:
    'Each variant’s conversion rate gets a Beta posterior from its visitors and conversions. The chance to be best is the probability that a variant has the highest true rate (or the lowest, when lower is better). Expected loss is how much rate you give up on average by choosing that variant, which is often a better stopping rule than the chance alone: stop when the smallest loss falls below a threshold you don’t care about. Lift compares posterior means with the first row. Results come from numerical integration, so they repeat exactly. The model assumes each visitor converts independently and at most once, and that traffic was split at random. Checking continuously and stopping early still raises the rate of false wins.',
  tags: [
    'bayesian ab test',
    'probability to be best',
    'chance to beat control',
    'expected loss',
    'beta binomial',
    'a/b/n test',
    'credible interval',
    'conversion rate',
    'uplift',
    'which variant is winning',
  ],
  equation:
    'θᵢ ~ Beta(α + conversions, β + visitors − conversions)\nP(i best) = ∫ fᵢ(t) ∏ⱼ≠ᵢ Fⱼ(t) dt\nLoss(i) = E[maxⱼ θⱼ − θᵢ] = ∫ Fᵢ(t) (1 − ∏ⱼ≠ᵢ Fⱼ(t)) dt\nLift = E[θᵢ] ÷ E[θ₁] − 1\nIntervals are equal-tailed posterior intervals.',
  sources: [
    {
      title: 'Evan Miller, Formulas for Bayesian A/B Testing',
      url: 'https://www.evanmiller.org/bayesian-ab-testing.html',
    },
    {
      title: 'Chris Stucchio (2015), Bayesian A/B Testing at VWO',
    },
  ],
  inputs: {
    variants: f.table({
      label: 'Variants',
      help: 'The first row is the control.',
      min: 2,
      max: MAX_V,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40 }),
        visitors: f.integer({ label: 'Visitors', min: 1, max: MAX_N }),
        conversions: f.integer({ label: 'Conversions', min: 0, max: MAX_N }),
      },
    }),
    goal: f.choice({
      label: 'Goal',
      options: { higher: 'Higher is better', lower: 'Lower is better' },
      default: 'higher',
    }),
    level: f.percent({ label: 'Credible level', min: 50, max: 99.9, default: 95 }),
    threshold: f.optional(
      f.percent({
        label: 'Acceptable loss',
        min: 0,
        max: 100,
        help: 'Optional stopping threshold for expected loss, in percentage points, such as 0.05.',
      }),
    ),
    prior: f.choice({
      label: 'Prior',
      options: {
        uniform: 'Uniform, Beta(1, 1)',
        jeffreys: 'Jeffreys, Beta(0.5, 0.5)',
        custom: 'Custom',
      },
      default: 'uniform',
      advanced: true,
    }),
    priorAlpha: f.number({
      label: 'Prior successes (α)',
      min: 0.5,
      max: 1000000,
      default: 1,
      when: { prior: 'custom' },
    }),
    priorBeta: f.number({
      label: 'Prior failures (β)',
      min: 0.5,
      max: 1000000,
      default: 1,
      when: { prior: 'custom' },
    }),
  },
  outputs: {
    verdict: f.text({ label: 'Most likely best' }),
    leader: f.hidden(f.text({ label: 'Leading variant' })),
    chance: f.hidden(pct('Chance it is best', 1)),
    loss: pts(
      'Expected loss if chosen',
      'Average rate given up by choosing the leading variant, in percentage points.',
    ),
    lift: f.optional(pct('Lift over control', 1, 'Relative change in the posterior mean rate.')),
    decision: f.optional(f.text({ label: 'Decision' })),
    decided: f.hidden(f.optional(f.boolean({ label: 'Loss below threshold' }))),
    results: f.table({
      label: 'Results by variant',
      columns: {
        variant: f.text({ label: 'Variant' }),
        chance: pct('Chance best', 1),
        loss: pts('Expected loss'),
        rate: pct('Mean rate'),
        low: pct('Low'),
        high: pct('High'),
      },
    }),
    versusControl: f.table({
      label: 'Compared with control',
      columns: {
        variant: f.text({ label: 'Variant' }),
        beats: pct('Chance better', 1),
        lift: pct('Lift', 1),
        liftLow: pct('Lift low', 1),
        liftHigh: pct('Lift high', 1),
      },
    }),
    intervals: f.hidden(
      f.table({
        label: 'Credible intervals',
        columns: { variant: f.text({ label: 'Variant' }), low: pct('Low'), high: pct('High') },
      }),
    ),
  },
  chart: {
    type: 'timeline',
    title: 'Credible intervals for each rate',
    table: 'intervals',
    label: 'variant',
    start: 'low',
    end: 'high',
  },
  compute: ({ variants, goal, level, threshold, prior, priorAlpha, priorBeta }) => {
    const seen = new Set<string>();
    const names = variants.map((v, i) => {
      const name = v.name.trim() || `Variant ${i + 1}`;
      const key = name.toLowerCase();
      check(
        !seen.has(key),
        `Two variants are named “${name}”. Give each its own name.`,
        'variants',
      );
      seen.add(key);
      check(
        v.conversions <= v.visitors,
        `“${name}” has more conversions than visitors.`,
        'variants',
      );
      return name;
    });
    const a = prior === 'custom' ? priorAlpha : prior === 'jeffreys' ? 0.5 : 1;
    const b = prior === 'custom' ? priorBeta : a;
    const res = compare(
      variants.map((v) => post(a + v.conversions, b + v.visitors - v.conversions)),
      (1 - level / 100) / 2,
      goal === 'lower',
    );
    let top = 0;
    let safe = 0;
    res.forEach((r, i) => {
      if (r.best > res[top].best + 1e-12) top = i;
      if (r.loss < res[safe].loss - 1e-15) safe = i;
    });
    const liftOf = (i: number) => (res[i].mean / res[0].mean - 1) * 100;
    const decided = threshold === null ? null : lossPts(res[safe].loss) <= threshold;
    return {
      verdict: `${names[top]} (${chanceText(res[top].best)})`,
      leader: names[top],
      chance: res[top].best * 100,
      loss: lossPts(res[top].loss),
      lift: top === 0 ? null : liftOf(top),
      decision:
        decided === null
          ? null
          : decided
            ? `Choose ${names[safe]}: its expected loss is within your threshold.`
            : `Keep testing: even ${names[safe]} has an expected loss above your threshold.`,
      decided,
      results: res.map((r, i) => ({
        variant: names[i],
        chance: r.best * 100,
        loss: lossPts(r.loss),
        rate: r.mean * 100,
        low: r.low * 100,
        high: r.high * 100,
      })),
      intervals: res.map((r, i) => ({ variant: names[i], low: r.low * 100, high: r.high * 100 })),
      versusControl: res.slice(1).map((r, i) => ({
        variant: names[i + 1],
        beats: r.beats * 100,
        lift: liftOf(i + 1),
        liftLow: (r.ratioLow - 1) * 100,
        liftHigh: (r.ratioHigh - 1) * 100,
      })),
    };
  },
  checks: {
    'Chances add up to 100%': (o) =>
      Math.abs(o.results.reduce((t, r) => t + r.chance, 0) - 100) < 1e-6,
    'Intervals are ordered': (o) =>
      o.results.every((r) => r.low >= 0 && r.low <= r.high && r.high <= 100) &&
      o.versusControl.every((r) => r.liftLow <= r.liftHigh),
    'Losses differ as the means do': (o, i) => {
      const sign = i.goal === 'lower' ? -1 : 1;
      const base = o.results[0];
      return o.results.every(
        (r) => Math.abs(r.loss - base.loss + sign * (r.rate - base.rate)) < 1e-3 + 1e-4 * base.rate,
      );
    },
  },
  probes: [
    { variants: many((i) => [1000000, 50000 + i * 150]) },
    { variants: many((i) => [MAX_N, 10 ** i]), prior: 'jeffreys', level: 99.9 },
    { variants: many((i) => [MAX_N, i % 2 ? MAX_N - i : i]), prior: 'jeffreys' },
    { variants: many((i) => [1000 * (i + 1), 100 * (i + 1) + i]), goal: 'lower' },
    { variants: many((i) => [10 ** Math.min(7, i + 1), Math.floor(10 ** Math.min(7, i + 1) / 3)]) },
    { variants: many((i) => [20, i * 2]), prior: 'jeffreys', level: 99.9 },
    { variants: many((i) => [MAX_N, 5000000 + i * 20000]) },
    { variants: many((i) => [5000, 5000 - i * i]), level: 99.9 },
    {
      variants: many((i) => [5000, 100 + i * 40]),
      prior: 'custom',
      priorAlpha: 0.5,
      priorBeta: 1000000,
    },
  ],
  examples: [
    {
      title: 'Three checkout pages',
      inputs: {
        variants: [
          { name: 'Control', visitors: 5000, conversions: 240 },
          { name: 'One page', visitors: 5000, conversions: 290 },
          { name: 'Express pay', visitors: 5000, conversions: 262 },
        ],
      },
      outputs: {
        leader: 'One page',
        chance: 88.351,
        results: [
          { chance: 0.819606, loss: 1.02511, low: 4.24199, high: 5.42837 },
          { chance: 88.351, loss: 0.0255108, low: 5.18597, high: 6.48284 },
          { chance: 10.8294, loss: 0.585287, low: 4.65658, high: 5.8931 },
        ],
        versusControl: [
          { beats: 98.7161, liftLow: 2.31668, liftHigh: 42.7006 },
          { beats: 84.2929, liftLow: -7.94863, liftHigh: 29.4639 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Small pilot',
      inputs: {
        variants: [
          { name: 'A', visitors: 9, conversions: 2 },
          { name: 'B', visitors: 9, conversions: 4 },
        ],
      },
      outputs: {
        leader: 'B',
        chance: 82.5077,
        results: [
          { chance: 17.4923, loss: 20.0675, low: 6.67395, high: 55.6095 },
          { chance: 82.5077, loss: 1.88573, low: 18.7086, high: 73.7622 },
        ],
        versusControl: [{ beats: 82.5077, liftLow: -45.5984, liftHigh: 629.535 }],
      },
      tolerance: 0.01,
    },
    {
      title: 'Three subject lines, 90% intervals',
      inputs: {
        variants: [
          { name: 'Plain', visitors: 12, conversions: 3 },
          { name: 'Question', visitors: 13, conversions: 5 },
          { name: 'Number', visitors: 17, conversions: 6 },
        ],
        level: 90,
      },
      outputs: {
        leader: 'Question',
        chance: 49.8623,
        results: [
          { chance: 14.4474, loss: 17.7254, low: 11.2666, high: 49.465 },
          { chance: 49.8623, loss: 6.29684, low: 20.6073, high: 60.9585 },
          { chance: 35.6903, loss: 9.45473, low: 19.8953, high: 55.4046 },
        ],
        versusControl: [
          { beats: 75.0877, liftLow: -39.9954, liftHigh: 283.831 },
          { beats: 70.2594, liftLow: -42.9141, liftHigh: 251.4 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Fewer cancellations is better',
      inputs: {
        variants: [
          { name: 'Current', visitors: 2000, conversions: 80 },
          { name: 'Reminder', visitors: 2000, conversions: 55 },
        ],
        goal: 'lower',
      },
      outputs: {
        leader: 'Reminder',
        chance: 98.5587,
        results: [
          { chance: 1.44134, loss: 1.25168, low: 3.22744, high: 4.95137 },
          { chance: 98.5587, loss: 0.00293033, low: 2.1208, high: 3.56283 },
        ],
        versusControl: [{ beats: 98.5587, liftLow: -50.8881, liftHigh: -3.7399 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'No conversions in the control',
      inputs: {
        variants: [
          { name: 'Control', visitors: 400, conversions: 0 },
          { name: 'New offer', visitors: 400, conversions: 4 },
        ],
        prior: 'jeffreys',
      },
      outputs: {
        leader: 'New offer',
        chance: 98.5225,
        results: [
          { chance: 1.47748, loss: 1.00067, low: 0.000122682, high: 0.625628 },
          { chance: 98.5225, loss: 0.00316831, low: 0.33846, high: 2.36003 },
        ],
        versusControl: [{ beats: 98.5225 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Prior from past campaigns',
      inputs: {
        variants: [
          { name: 'Control', visitors: 1000, conversions: 60 },
          { name: 'Variant', visitors: 1000, conversions: 75 },
        ],
        prior: 'custom',
        priorAlpha: 5,
        priorBeta: 95,
      },
      outputs: {
        leader: 'Variant',
        chance: 90.2083,
        results: [
          { chance: 9.79175, loss: 1.41248, low: 4.59397, high: 7.37594 },
          { chance: 90.2083, loss: 0.0488462, low: 5.81394, high: 8.87858 },
        ],
        versusControl: [{ beats: 90.2083, liftLow: -10.1691, liftHigh: 69.6158 }],
      },
      tolerance: 0.005,
    },
    {
      title: 'Stop on expected loss',
      inputs: {
        variants: [
          { name: 'Control', visitors: 100000, conversions: 5000 },
          { name: 'Variant', visitors: 100000, conversions: 5600 },
        ],
        threshold: 0.01,
      },
      outputs: {
        leader: 'Variant',
        chance: 100,
        decided: true,
        results: [
          { chance: 1.05064e-7, loss: 0.599988, low: 4.86666, high: 5.13684 },
          { chance: 100, loss: 1.67138e-11, low: 5.45922, high: 5.74424 },
        ],
        versusControl: [{ beats: 100, liftLow: 7.91961, liftHigh: 16.2347 }],
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    {
      inputs: {
        variants: [
          { name: 'A', visitors: 10, conversions: 11 },
          { name: 'B', visitors: 10, conversions: 1 },
        ],
      },
      message: 'more conversions',
    },
  ],
});

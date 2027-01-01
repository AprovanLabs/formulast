import { check, defineFormula, f, refuse } from 'formulast';
import { binomTails } from '../_shared/dist';
import { pct } from '../_shared/fields';

const MAX_C = 100;
const MAX_N = 100000;
const pa = (n: number, c: number, p: number) => binomTails(c, n, p)[0];

/** Smallest n at which lots of quality p are accepted with probability at most beta. */
function smallest(c: number, p: number, beta: number, from: number): number {
  let lo = Math.max(c, from - 1);
  let step = 1;
  let hi = lo + 1;
  while (pa(hi, c, p) > beta) {
    if (hi >= MAX_N) return Infinity;
    lo = hi;
    step *= 2;
    hi = Math.min(MAX_N, hi + step);
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (pa(mid, c, p) > beta) lo = mid;
    else hi = mid;
  }
  return hi;
}

export default defineFormula({
  title: 'Acceptance sampling plan',
  summary:
    'Designs a single sampling plan from producer and consumer risks and draws its OC curve.',
  about:
    'A single sampling plan inspects n items from a lot and accepts the lot if c or fewer are defective. Give the defect rate you consider good (often called AQL) and the rate you consider bad (LTPD), with the risks you will tolerate at each. The search returns the plan with the lowest accept number, and so the smallest sample, that meets both. You can also evaluate a plan you already have. Probabilities use the binomial model, which suits lots at least ten times the sample size. With a lot size, outgoing quality and inspection effort assume rejected lots are fully screened and defectives replaced. This is not a lookup of ISO 2859 or ANSI Z1.4 tables.',
  tags: [
    'acceptance sampling',
    'sampling plan',
    'aql',
    'ltpd',
    'oc curve',
    'operating characteristic',
    'incoming inspection',
    'aoql',
    'lot acceptance',
  ],
  equation:
    'Pa(p) = Σ (k = 0…c) C(n, k) pᵏ (1 − p)ⁿ⁻ᵏ\nPa(good) ≥ 1 − producer’s risk; Pa(bad) ≤ consumer’s risk\nAOQ = Pa × p × (N − n) ÷ N\nATI = n + (1 − Pa)(N − n)',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook: Choosing a single sampling plan',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section2/pmc232.htm',
    },
  ],
  chart: {
    type: 'line',
    table: 'curve',
    x: 'defective',
    y: ['accept'],
    title: 'Operating characteristic curve',
  },
  inputs: {
    mode: f.choice({
      label: 'Task',
      default: 'design',
      options: { design: 'Design a plan', evaluate: 'Evaluate a plan' },
    }),
    good: f.percent({ label: 'Acceptable defect rate (AQL)', min: 0.01, max: 50 }),
    bad: f.percent({ label: 'Rejectable defect rate (LTPD)', min: 0.05, max: 90 }),
    producer: f.percent({
      label: 'Producer’s risk',
      min: 0.1,
      max: 40,
      default: 5,
      when: { mode: 'design' },
      help: 'Chance of rejecting a good lot.',
    }),
    consumer: f.percent({
      label: 'Consumer’s risk',
      min: 0.1,
      max: 40,
      default: 10,
      when: { mode: 'design' },
      help: 'Chance of accepting a bad lot.',
    }),
    sample: f.integer({
      label: 'Sample size',
      min: 1,
      max: MAX_N,
      default: 50,
      when: { mode: 'evaluate' },
    }),
    accept: f.integer({
      label: 'Accept number',
      min: 0,
      max: 1000,
      default: 1,
      when: { mode: 'evaluate' },
    }),
    lot: f.optional(
      f.integer({
        label: 'Lot size',
        min: 2,
        max: 1e9,
        help: 'Optional. Adds outgoing quality and inspection effort.',
      }),
    ),
  },
  outputs: {
    n: f.integer({ label: 'Sample size (n)' }),
    c: f.integer({ label: 'Accept on this many or fewer (c)' }),
    reject: f.integer({ label: 'Reject on this many or more' }),
    alpha: pct('Actual producer’s risk', 2),
    beta: pct('Actual consumer’s risk', 2),
    aoq: f.optional(pct('Average outgoing quality at AQL', 3)),
    aoql: f.optional(pct('Worst average outgoing quality (AOQL)', 3)),
    ati: f.optional(f.number({ label: 'Average items inspected per lot at AQL', decimals: 0 })),
    curve: f.table({
      label: 'Curve data',
      columns: { defective: pct('Lot defective', 2), accept: pct('Chance of acceptance', 1) },
    }),
  },
  compute: (i) => {
    check(i.bad > i.good, 'The rejectable rate must be higher than the acceptable rate.', 'bad');
    const p1 = i.good / 100;
    const p2 = i.bad / 100;
    let n = i.sample;
    let c = i.accept;
    if (i.mode === 'design') {
      n = 1;
      let found = false;
      for (c = 0; c <= MAX_C; c++) {
        n = smallest(c, p2, i.consumer / 100, n);
        if (n === Infinity) break;
        if (pa(n, c, p1) >= 1 - i.producer / 100) {
          found = true;
          break;
        }
      }
      if (!found)
        refuse(
          'These rates are too close together for a practical plan. Widen the gap or accept more risk.',
          'bad',
        );
    } else check(c < n, 'The accept number must be smaller than the sample size.', 'accept');
    const N = i.lot;
    check(
      N === null || N > n,
      `The lot must be larger than the sample of ${n}. Inspect the whole lot instead.`,
      'lot',
    );
    const a1 = pa(n, c, p1);
    // Extend the curve until acceptance falls below 1%.
    let end = p2;
    for (let k = 0; k < 30 && end < 1 && pa(n, c, end) > 0.01; k++) end = Math.min(1, end * 1.25);
    const curve = Array.from({ length: 41 }, (_, k) => {
      const p = (end * k) / 40;
      return { defective: 100 * p, accept: 100 * pa(n, c, p) };
    });
    let aoq: number | null = null,
      aoql: number | null = null,
      ati: number | null = null;
    if (N !== null) {
      const keep = (N - n) / N;
      const q = (p: number) => p * pa(n, c, p) * keep;
      aoq = 100 * p1 * a1 * keep;
      ati = n + (1 - a1) * (N - n);
      let lo = 0,
        hi = end;
      for (let k = 0; k < 60; k++) {
        const m1 = lo + (hi - lo) / 3,
          m2 = hi - (hi - lo) / 3;
        if (q(m1) < q(m2)) lo = m1;
        else hi = m2;
      }
      aoql = 100 * q((lo + hi) / 2);
    }
    return {
      n,
      c,
      reject: c + 1,
      alpha: 100 * (1 - a1),
      beta: 100 * pa(n, c, p2),
      aoq,
      aoql,
      ati,
      curve,
    };
  },
  examples: [
    {
      title: 'Incoming parts, 1% and 6%',
      inputs: { good: 1, bad: 6, lot: 5000 },
      outputs: {
        n: 110,
        c: 3,
        alpha: 2.503814637,
        beta: 9.803038075,
        aoq: 0.9535126929,
        ati: 232.4365357,
        aoql: 1.727498919,
      },
      tolerance: 0.0001,
    },
    {
      title: 'Plan for 1% and 5%',
      inputs: { good: 1, bad: 5 },
      outputs: { n: 132, c: 3, alpha: 4.425250583, beta: 9.922830443 },
    },
    {
      title: 'Tighter consumer risk',
      inputs: { good: 0.5, bad: 3, consumer: 5 },
      outputs: { n: 257, c: 3, alpha: 4.119271033, beta: 4.905863753 },
    },
    {
      title: 'NIST plan (52, 3)',
      inputs: { mode: 'evaluate', good: 3, bad: 10, sample: 52, accept: 3, lot: 10000 },
      outputs: {
        alpha: 7.046261613,
        beta: 22.31870986,
        aoq: 2.774111368,
        ati: 752.9621053,
        aoql: 3.719009824,
      },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: { good: 5, bad: 4 }, message: 'higher' },
    { inputs: { good: 10, bad: 10.5 }, message: 'too close' },
  ],
});

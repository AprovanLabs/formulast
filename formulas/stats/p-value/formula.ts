import { check, defineFormula, f, steps } from 'formulast';
import { out, verdict, verdictField } from '../_shared/common';
import {
  chi2Sf,
  fSf,
  gammaTails,
  lgamma,
  normIsf,
  normPdf,
  normSf,
  tIsf,
  tSf,
} from '../_shared/dist';
import { invertRising, lbeta, maybe, nist } from '../_shared/inference';

type Tails = [number, number];

/** The x where a falling upper tail reaches q. */
function invertUpper(sf: (x: number) => number, q: number, guess: number) {
  let hi = guess;
  while (sf(hi) > q && hi < 1e300) hi *= 8;
  let lo = 0;
  if (sf(guess / 1e3) <= q) {
    hi = guess / 1e3;
    lo = hi;
    while (lo > 1e-300 && sf(lo) <= q) {
      hi = lo;
      lo /= 1e4;
    }
    return Math.exp(invertRising((t) => -sf(Math.exp(t)), -q, Math.log(lo), Math.log(hi)));
  }
  return invertRising((x) => -sf(x), -q, lo, hi);
}

export default defineFormula({
  title: 'P-value and critical value',
  summary:
    'Turns a z, t, chi-square, or F statistic into a p-value, or a significance level into a critical value.',
  about:
    'Use this when you already have a test statistic and need its p-value, or when you want the cutoff that a printed table would give. The p-value is the chance of a statistic at least this extreme if the null hypothesis were true. Chi-square and F tests normally use the right tail. For those skewed distributions, a two-sided p-value doubles the smaller tail and the two critical values each cut off half of α. The degrees of freedom may be fractional, as in Welch’s t test.',
  tags: [
    'p value',
    'critical value',
    't table',
    'chi square table',
    'f table',
    'z table',
    'significance',
    'hypothesis test',
    'how to find p value',
  ],
  equation:
    'right tail: p = P(X ≥ x)\nleft tail: p = P(X ≤ x)\ntwo-sided: p = 2 min(P(X ≤ x), P(X ≥ x))\ncritical value: the x whose tail area equals α (α/2 each side when two-sided)',
  sources: [nist('1.3.6.7 Tables for Probability Distributions', 'eda/section3/eda367')],
  inputs: {
    distribution: f.choice({
      label: 'Distribution',
      default: 'z',
      options: { z: 'z (normal)', t: 'Student’s t', chi2: 'Chi-square', f: 'F' },
    }),
    find: f.choice({
      label: 'Find',
      default: 'p',
      options: { p: 'p-value from a statistic', critical: 'Critical value from α' },
    }),
    statistic: f.optional(
      f.number({ label: 'Test statistic', min: -1e6, max: 1e6, when: { find: 'p' } }),
    ),
    df: f.optional(
      f.number({
        label: 'Degrees of freedom',
        min: 0.5,
        max: 10000,
        when: { distribution: ['t', 'chi2', 'f'] },
        follows: { distribution: { f: { label: 'Numerator degrees of freedom' } } },
      }),
    ),
    df2: f.optional(
      f.number({
        label: 'Denominator degrees of freedom',
        min: 0.5,
        max: 10000,
        when: { distribution: 'f' },
      }),
    ),
    tail: f.choice({
      label: 'Tail',
      default: 'standard',
      options: {
        standard: 'Usual for this test',
        two: 'Two-sided',
        right: 'Right tail',
        left: 'Left tail',
      },
      help: 'The usual choice is two-sided for z and t, and right-tailed for chi-square and F.',
    }),
    alpha: f.number({
      label: 'Significance level (α)',
      min: 0.000001,
      max: 0.5,
      default: 0.05,
    }),
  },
  outputs: {
    pValue: maybe('p-value'),
    critical: out('Critical value', 'For a two-sided test, the upper cutoff.'),
    conclusion: f.optional(verdictField),
    lowerCritical: maybe('Lower critical value'),
    region: f.text({ label: 'Tail used' }),
    below: maybe('P(X ≤ statistic)'),
    above: maybe('P(X ≥ statistic)'),
    curve: f.table({
      label: 'Curve',
      columns: { x: out('Statistic'), density: out('Density'), tail: out('Rejection region') },
    }),
  },
  headline: { find: { critical: 'critical' } },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'x',
    y: ['density', 'tail'],
    title: 'Distribution and rejection region',
  },
  compute: ({ distribution, find, statistic, df, df2, tail: chosen, alpha }) => {
    const sym = distribution === 'z' || distribution === 't';
    const tail = chosen === 'standard' ? (sym ? 'two' : 'right') : chosen;
    if (find === 'p') check(statistic !== null, 'Enter the test statistic.', 'statistic');
    if (distribution !== 'z') check(df !== null, 'Enter the degrees of freedom.', 'df');
    if (distribution === 'f')
      check(df2 !== null, 'Enter the denominator degrees of freedom.', 'df2');
    if (!sym && statistic !== null)
      check(statistic >= 0, 'Chi-square and F statistics can’t be negative.', 'statistic');
    const d1 = df ?? 1;
    const d2 = df2 ?? 1;

    let tails: (x: number) => Tails;
    let upper: (q: number) => number;
    let lower: (q: number) => number;
    let pdf: (x: number) => number;
    if (sym) {
      const sf = distribution === 'z' ? normSf : (x: number) => tSf(x, d1);
      tails = (x) => [sf(-x), sf(x)];
      upper = distribution === 'z' ? normIsf : (q) => tIsf(q, d1);
      lower = (q) => -upper(q);
      if (distribution === 'z') pdf = normPdf;
      else {
        const c = -lbeta(d1 / 2, 0.5) - 0.5 * Math.log(d1);
        pdf = (x) => Math.exp(c - ((d1 + 1) / 2) * Math.log1p((x * x) / d1));
      }
    } else if (distribution === 'chi2') {
      tails = (x) => gammaTails(d1 / 2, x / 2);
      upper = (q) => invertUpper((x) => chi2Sf(x, d1), q, d1 + 1);
      lower = (q) => invertUpper((x) => -tails(x)[0], -q, d1 + 1);
      const c = -(d1 / 2) * Math.LN2 - lgamma(d1 / 2);
      pdf = (x) => Math.exp(c + (d1 / 2 - 1) * Math.log(x) - x / 2);
    } else {
      tails = (x) => {
        if (x <= 0) return [0, 1];
        const hi = fSf(x, d1, d2);
        if (hi < 0.5) return [1 - hi, hi];
        const lo = fSf(1 / x, d2, d1);
        return [lo, 1 - lo];
      };
      upper = (q) => invertUpper((x) => fSf(x, d1, d2), q, 1);
      lower = (q) => 1 / invertUpper((x) => fSf(x, d2, d1), q, 1);
      const c = (d1 / 2) * Math.log(d1 / d2) - lbeta(d1 / 2, d2 / 2);
      pdf = (x) =>
        Math.exp(c + (d1 / 2 - 1) * Math.log(x) - ((d1 + d2) / 2) * Math.log1p((d1 * x) / d2));
    }

    const each = tail === 'two' ? alpha / 2 : alpha;
    const hiCut = tail === 'left' ? null : upper(each);
    const loCut = tail === 'right' ? null : lower(each);

    let from: number;
    let to: number;
    if (sym) {
      const reach = Math.max(Math.abs(hiCut ?? loCut!), Math.abs(statistic ?? 0));
      to = Math.min(Math.max(4, reach * 1.25), 40);
      from = -to;
    } else {
      const reach = Math.max(hiCut ?? loCut!, statistic ?? 0);
      to = Math.min(Math.max(upper(0.005), reach * 1.2), upper(0.005) * 4);
      from = d1 < 2 ? to / 100 : 0;
    }
    const cuts = [loCut, hiCut].filter((c): c is number => c !== null && c > from && c < to);
    const xs = [...steps(from, to, 61), ...cuts].sort((a, b) => a - b);
    const curve = xs.map((x) => {
      const density = !sym && x === 0 && d1 > 2 ? 0 : pdf(x === 0 && !sym ? 1e-12 * to : x);
      const inside = (loCut !== null && x <= loCut) || (hiCut !== null && x >= hiCut);
      return { x, density, tail: inside ? density : 0 };
    });

    const region = tail === 'two' ? 'Two-sided' : tail === 'right' ? 'Right tail' : 'Left tail';
    const base = {
      critical: (hiCut ?? loCut)!,
      lowerCritical: tail === 'two' ? loCut : null,
      region,
      curve,
    };
    if (statistic === null)
      return { ...base, pValue: null, conclusion: null, below: null, above: null };
    const [below, above] = tails(statistic);
    const p =
      tail === 'right' ? above : tail === 'left' ? below : Math.min(1, 2 * Math.min(below, above));
    return { ...base, pValue: p, conclusion: verdict(p, alpha), below, above };
  },
  examples: [
    {
      title: 't statistic with 15 degrees of freedom',
      inputs: { distribution: 't', statistic: 2.5, df: 15 },
      outputs: { pValue: 0.02450580325, critical: 2.131449546, lowerCritical: -2.131449546 },
    },
    {
      title: 'z = 1.96',
      inputs: { statistic: 1.96 },
      outputs: { pValue: 0.0499957903, critical: 1.959963985 },
    },
    {
      title: 'Chi-square statistic',
      inputs: { distribution: 'chi2', statistic: 7.8, df: 3 },
      outputs: { pValue: 0.05033109786, critical: 7.814727903 },
    },
    {
      title: 'F statistic',
      inputs: { distribution: 'f', statistic: 4.2, df: 2, df2: 27 },
      outputs: { pValue: 0.02581468196, critical: 3.354130829 },
    },
    {
      title: 'Critical t at α = 0.01, left tail',
      inputs: { distribution: 't', find: 'critical', df: 9, tail: 'left', alpha: 0.01 },
      outputs: { critical: -2.821437925, pValue: null },
    },
    {
      title: 'Two-sided F cutoffs',
      inputs: { distribution: 'f', find: 'critical', df: 10, df2: 12, tail: 'two' },
      outputs: { critical: 3.37355285, lowerCritical: 0.2761709627 },
    },
    {
      title: 'Left-tailed chi-square',
      inputs: { distribution: 'chi2', statistic: 0.5, df: 4, tail: 'left' },
      outputs: { pValue: 0.02649902116, critical: 0.7107230214 },
    },
  ],
  refusals: [
    { inputs: {}, message: 'test statistic' },
    { inputs: { distribution: 't', statistic: 2 }, message: 'degrees of freedom' },
    { inputs: { distribution: 'chi2', statistic: -1, df: 2 }, message: 'negative' },
  ],
});

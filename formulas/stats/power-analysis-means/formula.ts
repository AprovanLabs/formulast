import { check, defineFormula, f, refuse } from 'formulast';
import { alpha, out } from '../_shared/common';
import { normInv, normIsf } from '../_shared/dist';
import { invertRising } from '../_shared/inference';
import { criticalT, tPower } from './power';

const MAX_N = 1e7;

export default defineFormula({
  title: 'Power analysis for means',
  summary: 'Finds the sample size, power, or smallest detectable difference for a t test of means.',
  about:
    'Fill in any two of sample size, difference, and power, and this works out the third. The difference and standard deviation share the same units; set the standard deviation to 1 to enter Cohen’s d directly. For a paired design, the standard deviation is that of the differences between pairs. Power comes from the noncentral t distribution, assuming independent, roughly normal observations and equal variances in both groups. Required sample sizes are rounded up, and the power shown is what that rounded size achieves. Allow extra for dropouts.',
  tags: [
    'power analysis',
    'sample size',
    'statistical power',
    't test power',
    'cohens d',
    'minimum detectable effect',
    'effect size',
    'how many samples do i need',
  ],
  equation:
    'd = δ ÷ σ\ntwo groups: λ = d ÷ √(1/n₁ + 1/n₂), df = n₁ + n₂ − 2\none group or paired: λ = d √n, df = n − 1\npower = P(T′ > t_crit) for noncentral t with parameter λ',
  sources: [
    {
      title:
        'J. Cohen, Statistical Power Analysis for the Behavioral Sciences, 2nd ed. (1988), chapter 2',
    },
    {
      title: 'R documentation: power.t.test, power calculations for t-tests of means',
      url: 'https://stat.ethz.ch/R-manual/R-devel/library/stats/html/power.t.test.html',
    },
  ],
  inputs: {
    design: f.choice({
      label: 'Design',
      default: 'two',
      options: { two: 'Two independent groups', one: 'One group', paired: 'Paired measurements' },
    }),
    n: f.optional(
      f.integer({
        label: 'Sample size per group',
        min: 2,
        max: MAX_N,
        follows: {
          design: {
            one: { label: 'Sample size' },
            paired: { label: 'Number of pairs' },
          },
        },
      }),
    ),
    difference: f.optional(f.number({ label: 'Difference to detect', min: 1e-9, max: 1e12 })),
    power: f.optional(f.percent({ label: 'Power', min: 1, max: 99.99 })),
    sd: f.number({
      label: 'Standard deviation',
      min: 1e-9,
      max: 1e12,
      follows: { design: { paired: { label: 'Standard deviation of differences' } } },
    }),
    oneSided: f.boolean({ label: 'One-sided test', default: false }),
    ratio: f.number({
      label: 'Size of group 2 relative to group 1',
      min: 0.1,
      max: 10,
      default: 1,
      advanced: true,
      when: { design: 'two' },
    }),
    alpha,
  },
  solve: { inputs: ['n', 'difference', 'power'], count: 2 },
  headline: 'lead',
  outputs: {
    size: f.integer({
      label: 'Sample size per group',
      follows: { design: { one: { label: 'Sample size' }, paired: { label: 'Number of pairs' } } },
    }),
    achieved: f.percent({ label: 'Power' }),
    detectable: out('Detectable difference'),
    lead: f.text({ label: 'Lead' }),
    size2: f.optional(f.integer({ label: 'Sample size in group 2' })),
    total: f.integer({ label: 'Total observations' }),
    effect: out('Effect size (Cohen’s d)'),
    critical: out('Critical t'),
    df: out('Degrees of freedom'),
    curve: f.table({
      label: 'Power curve',
      columns: { n: f.integer({ label: 'Sample size' }), power: f.percent({ label: 'Power' }) },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 'n', y: ['power'], title: 'Power by sample size' },
  compute: ({ design, n, difference, power, sd, oneSided, ratio, alpha }) => {
    const given = [n, difference, power].filter((v) => v !== null).length;
    check(given === 2, 'Fill in exactly two of sample size, difference, and power.');
    const two = !oneSided;
    const q = two ? alpha / 2 : alpha;
    const pair = design === 'two';
    const r = pair ? ratio : 1;
    const n2of = (m: number) => (pair ? Math.max(2, Math.ceil(m * r - 1e-9)) : 0);
    const dfOf = (m: number) => (pair ? m + n2of(m) - 2 : m - 1);
    const kOf = (m: number) => (pair ? 1 / Math.sqrt(1 / m + 1 / n2of(m)) : Math.sqrt(m));
    const powerAt = (m: number, d: number) => {
      const df = dfOf(m);
      return tPower(criticalT(q, df), df, d * kOf(m), two);
    };
    const target = power === null ? 0 : power / 100;
    if (power !== null)
      check(target > alpha + 1e-9, 'Choose a power above the significance level.', 'power');

    let size = n ?? 0;
    let d = difference === null ? 0 : difference / sd;
    if (difference !== null)
      check(d <= 1000, 'That difference is enormous next to the standard deviation.', 'difference');

    if (n === null) {
      check(
        powerAt(MAX_N, d) >= target,
        'More than 10 million observations would be needed. Check the difference and standard deviation.',
        'difference',
      );
      const zsum = normIsf(q) + normInv(target);
      const per = pair ? 1 + 1 / r : 1;
      const guess = Math.min(MAX_N, Math.max(2, Math.ceil(((zsum * zsum) / (d * d)) * per)));
      let lo = 1;
      let hi = guess;
      if (powerAt(guess, d) >= target) {
        let step = 1;
        while (hi - step >= 2 && powerAt(hi - step, d) >= target) {
          hi -= step;
          step *= 4;
        }
        lo = Math.max(1, hi - step);
      } else {
        let step = 1;
        lo = guess;
        hi = Math.min(MAX_N, lo + step);
        while (powerAt(hi, d) < target) {
          lo = hi;
          step *= 4;
          hi = Math.min(MAX_N, lo + step);
        }
      }
      while (hi - lo > 1) {
        const m = Math.floor((lo + hi) / 2);
        if (powerAt(m, d) >= target) hi = m;
        else lo = m;
      }
      size = hi;
    }
    const df = dfOf(size);
    const critical = criticalT(q, df);
    const k = kOf(size);
    if (difference === null) {
      let top = critical + normInv(target) + 2;
      for (let i = 0; i < 20 && tPower(critical, df, top, two) < target; i++) top *= 2;
      if (tPower(critical, df, top, two) < target)
        refuse('No detectable difference was found for these settings.');
      d = invertRising((l) => tPower(critical, df, l, two), target, 0, top, 1e-10) / k;
    }
    const achieved = tPower(critical, df, d * k, two);

    const end = Math.max(12, Math.min(MAX_N, Math.ceil(size * 2)));
    const xs = new Set<number>([size]);
    for (let i = 0; i <= 14; i++) xs.add(Math.round(2 + ((end - 2) * i) / 14));
    const curve = [...xs]
      .sort((a, b) => a - b)
      .map((m) => ({ n: m, power: 100 * (m === size ? achieved : powerAt(m, d)) }));
    const size2 = n2of(size);
    return {
      size,
      achieved: 100 * achieved,
      detectable: d * sd,
      lead: n === null ? 'size' : difference === null ? 'detectable' : 'achieved',
      size2: pair && r !== 1 ? size2 : null,
      total: size + size2,
      effect: d,
      critical,
      df,
      curve,
    };
  },
  examples: [
    {
      title: 'Sample size for a medium effect',
      inputs: { difference: 5, sd: 10, power: 80 },
      outputs: { size: 64, total: 128, achieved: 80.14595579, effect: 0.5 },
    },
    {
      title: 'Power with 20 per group',
      inputs: { n: 20, difference: 0.8, sd: 1 },
      outputs: { achieved: 69.34041966, critical: 2.024394164 },
    },
    {
      title: 'Detectable difference, paired',
      inputs: { design: 'paired', n: 15, power: 90, sd: 4 },
      outputs: { detectable: 3.603489306 },
    },
    {
      title: 'One-sided, one group',
      inputs: { design: 'one', difference: 0.3, sd: 1, power: 90, oneSided: true, alpha: 0.01 },
      outputs: { size: 148 },
    },
    {
      title: 'Twice as many controls',
      inputs: { n: 30, difference: 0.6, sd: 1, ratio: 2 },
      outputs: { size2: 60, achieved: 75.61390062 },
    },
    {
      title: 'Very small sample',
      inputs: { design: 'one', n: 3, difference: 2, sd: 1 },
      outputs: { achieved: 47.07494313 },
    },
  ],
  refusals: [
    { inputs: { n: 10, sd: 1 }, message: 'exactly two' },
    { inputs: { n: 10, power: 3, sd: 1 }, message: 'above the significance' },
  ],
});

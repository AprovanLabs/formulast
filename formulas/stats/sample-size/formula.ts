import { check, defineFormula, f } from 'formulast';
import { confidence, linked, spread } from '../_shared/common';
import { normInv, normIsf } from '../_shared/dist';

const up = (n: number) => Math.max(2, Math.ceil(n - 1e-9));

export default defineFormula({
  title: 'Sample size',
  summary: 'Works out how many observations a survey, measurement, or two-group comparison needs.',
  about:
    'Choose what the study is for. To estimate a proportion or a mean, set the margin of error you can accept; leave the expected proportion at 50% when unsure, since that gives the largest sample. A known population size trims the requirement for small populations. To compare two proportions, as in an A/B test, give the baseline and the rate you want to detect, and the result is the number needed in each group. These normal approximations assume simple random sampling and count completed responses only.',
  tags: [
    'survey size',
    'power analysis',
    'cochran',
    'how many respondents',
    'a/b test sample size',
    'margin of error',
    'finite population',
    'how many people should i survey',
  ],
  equation:
    'proportion: n₀ = z² p(1 − p) ÷ e²\nmean: n₀ = (z σ ÷ e)²\nfinite population: n = n₀ ÷ (1 + (n₀ − 1)/N)\ntwo proportions: n = [z_α √(2p̄(1 − p̄)) + z_β √(p₁(1 − p₁) + p₂(1 − p₂))]² ÷ (p₁ − p₂)²',
  sources: [
    { title: 'W. G. Cochran, Sampling Techniques, 3rd ed. (1977), chapter 4' },
    {
      title:
        'J. L. Fleiss, B. Levin, M. C. Paik, Statistical Methods for Rates and Proportions, 3rd ed. (2003)',
    },
  ],
  inputs: {
    goal: f.choice({
      label: 'Goal of the study',
      default: 'proportion',
      options: {
        proportion: 'Estimate a proportion',
        mean: 'Estimate a mean',
        compare: 'Compare two proportions',
      },
    }),
    level: confidence,
    proportion: f.percent({
      label: 'Expected proportion',
      help: '50% gives the largest, safest sample.',
      when: { goal: 'proportion' },
      min: 0.1,
      max: 99.9,
      default: 50,
    }),
    margin: f.percent({
      label: 'Margin of error',
      when: { goal: 'proportion' },
      help: 'In percentage points, plus or minus.',
      min: 0.1,
      max: 50,
      default: 5,
    }),
    baseline: f.optional(
      f.percent({
        label: 'Baseline proportion',
        help: 'The current rate.',
        when: { goal: 'compare' },
        min: 0.1,
        max: 99.9,
      }),
    ),
    target: f.optional(
      f.percent({
        label: 'Proportion to detect',
        when: { goal: 'compare' },
        min: 0.1,
        max: 99.9,
      }),
    ),
    power: f.percent({
      label: 'Power',
      when: { goal: 'compare' },
      min: 50,
      max: 99.9,
      default: 80,
    }),
    sd: f.optional(linked(spread('Expected standard deviation'), { when: { goal: 'mean' } })),
    meanMargin: f.optional(
      linked(
        spread('Margin of error', 'Plus or minus, in the same units as the standard deviation.'),
        { when: { goal: 'mean' } },
      ),
    ),
    population: f.optional(
      f.integer({
        label: 'Population size',
        help: 'For estimates only. Leave blank if large or unknown.',
        min: 2,
        max: 1e12,
      }),
    ),
    oneSided: f.boolean({
      label: 'One-sided comparison',
      default: false,
      when: { goal: 'compare' },
    }),
  },
  outputs: {
    size: f.integer({
      label: 'Required sample size',
      follows: { goal: { compare: { label: 'Required sample size per group' } } },
    }),
    applies: f.text({ label: 'This number is' }),
    total: f.integer({ label: 'Total observations' }),
    critical: f.number({ label: 'Critical z' }),
  },
  compute: (i) => {
    const a = 1 - i.level / 100;
    const z = normIsf(a / 2);
    if (i.goal === 'compare') {
      check(i.baseline !== null, 'Enter the baseline proportion for the comparison.', 'baseline');
      const p = i.baseline / 100;
      check(i.target !== null, 'Enter the proportion you want to detect.', 'target');
      const q = i.target / 100;
      check(
        Math.abs(q - p) >= 0.0001 - 1e-12,
        'Set a target at least 0.01 points away from the baseline.',
        'target',
      );
      const za = i.oneSided ? normIsf(a) : z;
      const zb = normInv(i.power / 100);
      const bar = (p + q) / 2;
      const s = za * Math.sqrt(2 * bar * (1 - bar)) + zb * Math.sqrt(p * (1 - p) + q * (1 - q));
      const size = up((s * s) / ((p - q) * (p - q)));
      return { size, applies: 'Per group', total: 2 * size, critical: za };
    }
    const p = i.proportion / 100;
    let n0: number;
    if (i.goal === 'mean') {
      check(i.sd !== null, 'Enter the expected standard deviation.', 'sd');
      check(i.meanMargin !== null, 'Enter the margin of error you can accept.', 'meanMargin');
      n0 = ((z * i.sd) / i.meanMargin) ** 2;
    } else n0 = (z * z * p * (1 - p)) / (i.margin / 100) ** 2;
    if (i.population !== null) n0 = n0 / (1 + (n0 - 1) / i.population);
    check(
      n0 <= 1e12,
      'That margin is too tight for this spread. Widen the margin of error.',
      'meanMargin',
    );
    const size = up(n0);
    return { size, applies: 'For the whole sample', total: size, critical: z };
  },
  examples: [
    {
      title: 'National poll, ±3 points',
      inputs: { goal: 'proportion', proportion: 50, margin: 3 },
      outputs: { size: 1068, critical: 1.959963985 },
    },
    {
      title: 'Company of 2,000 employees',
      inputs: { margin: 5, population: 2000 },
      outputs: { size: 323 },
    },
    {
      title: 'Estimating a mean',
      inputs: { goal: 'mean', sd: 15, meanMargin: 3, level: 99 },
      outputs: { size: 166 },
    },
    {
      title: 'A/B test from 10% to 12%',
      inputs: {
        goal: 'compare',
        baseline: 10,
        target: 12,
      },
      outputs: { size: 3841, total: 7682 },
    },
    {
      title: 'One-sided comparison, 90% power',
      inputs: {
        goal: 'compare',
        baseline: 30,
        target: 20,
        power: 90,
        oneSided: true,
      },
      outputs: { size: 320 },
    },
  ],
  refusals: [
    { inputs: { goal: 'compare', target: 12 }, message: 'Enter the baseline' },
    { inputs: { goal: 'compare', baseline: 20, target: 20 }, message: 'away from the baseline' },
  ],
});

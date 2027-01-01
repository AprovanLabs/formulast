import { check, defineFormula, f } from 'formulast';
import { alpha, out, pValue, tailP, tails, verdict, verdictField } from '../_shared/common';
import { normIsf, normSf } from '../_shared/dist';

const count = (label: string, min = 0) => f.integer({ label, min, max: 1e9 });
const points = (label: string) =>
  f.number({ label, unit: 'pts', decimals: 2, help: 'Percentage points.' });

export default defineFormula({
  title: 'A/B test significance',
  summary:
    'Checks whether the difference between two conversion rates is statistically significant.',
  about:
    'Compares a variant (B) with a control (A) using a two-proportion z-test with pooled variance. The interval for the difference is the unpooled, two-sided Wald interval at 1 − α. Decide the sample size before you start: stopping as soon as the result turns significant inflates false positives. Each visitor should be counted once, and the approximation needs roughly ten conversions and ten non-conversions per group.',
  tags: [
    'ab test',
    'split test',
    'two proportion z test',
    'conversion rate',
    'statistical significance',
    'uplift',
    'experiment',
    'p value',
    'is my a/b test significant',
  ],
  equation:
    'p = (x_A + x_B) ÷ (n_A + n_B)\nz = (p_B − p_A) ÷ √(p(1 − p)(1/n_A + 1/n_B))\nlift = (p_B − p_A) ÷ p_A',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.3.3 How can we determine whether two processes produce the same proportion of defectives?',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section3/prc33.htm',
    },
  ],
  inputs: {
    visitorsA: count('Visitors in A (control)', 1),
    conversionsA: count('Conversions in A'),
    visitorsB: count('Visitors in B (variant)', 1),
    conversionsB: count('Conversions in B'),
    tail: tails('B is higher', 'B is lower'),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    rateA: f.percent({ label: 'Conversion rate A', decimals: 2 }),
    rateB: f.percent({ label: 'Conversion rate B', decimals: 2 }),
    difference: points('Difference (B − A)'),
    lift: f.optional(f.percent({ label: 'Relative lift', decimals: 1 })),
    lower: points('Interval lower bound'),
    upper: points('Interval upper bound'),
    z: out('z statistic'),
  },
  compute: ({ visitorsA: na, conversionsA: xa, visitorsB: nb, conversionsB: xb, tail, alpha }) => {
    check(xa <= na, 'Conversions can’t exceed visitors.', 'conversionsA');
    check(xb <= nb, 'Conversions can’t exceed visitors.', 'conversionsB');
    const pooled = (xa + xb) / (na + nb);
    check(
      xa + xb > 0 && xa + xb < na + nb,
      'The test needs at least one conversion and one non-conversion.',
    );
    const a = xa / na;
    const b = xb / nb;
    const d = b - a;
    const z = d / Math.sqrt(pooled * (1 - pooled) * (1 / na + 1 / nb));
    const p = tailP(z, normSf, tail);
    const half = normIsf(alpha / 2) * Math.sqrt((a * (1 - a)) / na + (b * (1 - b)) / nb);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      rateA: a * 100,
      rateB: b * 100,
      difference: d * 100,
      lift: xa === 0 ? null : (d / a) * 100,
      lower: (d - half) * 100,
      upper: (d + half) * 100,
      z,
    };
  },
  examples: [
    {
      title: 'New signup page',
      inputs: { visitorsA: 5000, conversionsA: 250, visitorsB: 5000, conversionsB: 310 },
      outputs: {
        z: 2.609583752,
        pValue: 0.009065245246,
        rateA: 5,
        rateB: 6.2,
        difference: 1.2,
        lift: 24,
        lower: 0.29903033,
        upper: 2.10096967,
      },
    },
    {
      title: 'Too close to call',
      inputs: {
        visitorsA: 800,
        conversionsA: 96,
        visitorsB: 850,
        conversionsB: 108,
        tail: 'greater',
      },
      outputs: {
        pValue: 0.3316574818,
        conclusion: 'Not significant at α = 0.05',
      },
    },
    {
      title: 'No conversions in the control',
      inputs: { visitorsA: 100, conversionsA: 0, visitorsB: 100, conversionsB: 6 },
      outputs: { lift: null, pValue: 0.01287964265 },
    },
    {
      title: 'Rare conversions at scale',
      inputs: { visitorsA: 10000000, conversionsA: 2000, visitorsB: 10000000, conversionsB: 2300 },
      outputs: { rateA: 0.02, rateB: 0.023, difference: 0.003, z: 4.575448997 },
    },
  ],
  refusals: [
    {
      inputs: { visitorsA: 10, conversionsA: 11, visitorsB: 10, conversionsB: 2 },
      message: 'exceed',
    },
  ],
});

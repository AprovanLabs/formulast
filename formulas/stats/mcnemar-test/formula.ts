import { check, defineFormula, f } from 'formulast';
import { alpha, pValue, verdict, verdictField } from '../_shared/common';
import { chi2Sf, normIsf } from '../_shared/dist';
import { binomTest, count, maybe } from '../_shared/inference';

export default defineFormula({
  title: 'McNemar’s test',
  summary:
    'Tests whether a yes-or-no outcome changed between two measurements of the same subjects.',
  about:
    'Count subjects by their outcome before and after, or under two conditions applied to the same people. Only the subjects who changed carry information about a shift; those with the same outcome both times affect the rates but not the test. The exact version is a two-sided binomial test on the changers and is chosen automatically when fewer than 25 changed. Otherwise the chi-square version is used, with Edwards’ continuity correction unless you turn it off. The interval for the change in rate uses the Wald method.',
  tags: [
    'mcnemar',
    'paired proportions',
    'before and after',
    'matched pairs',
    'binary outcome',
    '2x2 table',
    'hypothesis test',
    'p value',
    'did the proportion change',
  ],
  equation:
    'b = yes → no, c = no → yes\nχ² = (|b − c| − 1)² ÷ (b + c), df = 1\nexact: two-sided binomial test of b in b + c trials at p = ½\nchange = (c − b) ÷ n; SE = √(b + c − (b − c)²/n) ÷ n',
  sources: [
    {
      title:
        'Q. McNemar, Note on the sampling error of the difference between correlated proportions or percentages, Psychometrika 12 (1947)',
      url: 'https://doi.org/10.1007/BF02295996',
    },
    {
      title: 'statsmodels reference: mcnemar',
      url: 'https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html',
    },
  ],
  inputs: {
    bothYes: count('Yes before, yes after', 1e7),
    yesNo: count('Yes before, no after', 1e7),
    noYes: count('No before, yes after', 1e7),
    bothNo: count('No before, no after', 1e7),
    method: f.choice({
      label: 'Test',
      default: 'auto',
      options: { auto: 'Automatic', exact: 'Exact binomial', chi2: 'Chi-square' },
    }),
    correction: f.boolean({
      label: 'Continuity correction',
      help: 'Applies to the chi-square test only.',
      default: true,
      advanced: true,
      when: { method: ['auto', 'chi2'] },
    }),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    used: f.text({ label: 'Test used' }),
    statistic: maybe('Chi-square statistic'),
    changed: f.integer({ label: 'Subjects who changed' }),
    before: f.percent({ label: 'Yes rate before' }),
    after: f.percent({ label: 'Yes rate after' }),
    change: f.number({ label: 'Change', unit: 'pts' }),
    low: f.number({
      label: 'Change, lower bound',
      unit: 'pts',
      help: 'Two-sided interval at 1 − α.',
    }),
    high: f.number({
      label: 'Change, upper bound',
      unit: 'pts',
      help: 'Two-sided interval at 1 − α.',
    }),
    oddsRatio: maybe('Matched odds ratio', 'No → yes divided by yes → no.'),
  },
  compute: ({ bothYes: a, yesNo: b, noYes: c, bothNo: d, method, correction, alpha }) => {
    const m = b + c;
    const n = a + m + d;
    check(m > 0, 'No subject changed, so there is nothing to test.', 'yesNo');
    const exact = method === 'exact' || (method === 'auto' && m < 25);
    const gap = Math.max(0, Math.abs(b - c) - (correction ? 1 : 0));
    const stat = exact ? null : (gap * gap) / m;
    const p = stat === null ? binomTest(b, m, 0.5, 'two') : chi2Sf(stat, 1);
    const diff = (c - b) / n;
    const half = normIsf(alpha / 2) * (Math.sqrt(m - ((b - c) * (b - c)) / n) / n);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      used: exact
        ? 'Exact binomial'
        : correction
          ? 'Chi-square with continuity correction'
          : 'Chi-square',
      statistic: stat,
      changed: m,
      before: (100 * (a + b)) / n,
      after: (100 * (a + c)) / n,
      change: 100 * diff,
      low: 100 * Math.max(-1, diff - half),
      high: 100 * Math.min(1, diff + half),
      oddsRatio: b > 0 ? c / b : null,
    };
  },
  examples: [
    {
      title: 'Approval before and after a talk',
      inputs: { bothYes: 60, yesNo: 12, noYes: 28, bothNo: 40 },
      outputs: {
        statistic: 5.625,
        pValue: 0.01770606581,
        before: 51.42857143,
        after: 62.85714286,
        low: 2.779106098,
      },
    },
    {
      title: 'Few changers, exact',
      inputs: { bothYes: 10, yesNo: 2, noYes: 9, bothNo: 15 },
      outputs: { pValue: 0.0654296875 },
    },
    {
      title: 'Without correction',
      inputs: { bothYes: 794, yesNo: 150, noYes: 86, bothNo: 570, correction: false },
      outputs: { pValue: 3.099293441e-5, statistic: 17.3559322 },
    },
    {
      title: 'Chi-square on a small table',
      inputs: { bothYes: 5, yesNo: 8, noYes: 3, bothNo: 6, method: 'chi2' },
      outputs: { pValue: 0.227799994, statistic: 1.454545455 },
    },
  ],
  refusals: [
    { inputs: { bothYes: 5, yesNo: 0, noYes: 0, bothNo: 5 }, message: 'No subject changed' },
  ],
});

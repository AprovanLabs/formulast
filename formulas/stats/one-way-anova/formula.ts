import { check, defineFormula, f, mean, stdev, sum } from 'formulast';
import { alpha, out, pValue, readNumbers, verdict, verdictField } from '../_shared/common';
import { fIsf, fSf } from '../_shared/dist';

export default defineFormula({
  title: 'One-way ANOVA',
  summary: 'Tests whether several groups share the same mean using an F test.',
  about:
    'Analysis of variance compares the spread between group means with the spread inside the groups. A significant result says at least one group differs, without saying which. It assumes independent observations, roughly normal values within each group, and similar variances. Eta squared is the share of total variation explained by group membership. Put one group on each line, optionally starting with a name and a colon.',
  tags: [
    'anova',
    'analysis of variance',
    'f test',
    'compare means',
    'eta squared',
    'hypothesis test',
    'p value',
    'do these groups differ',
  ],
  equation:
    'SSB = Σ nᵢ(x̄ᵢ − x̄)²\nSSW = ΣΣ (xᵢⱼ − x̄ᵢ)²\nF = [SSB ÷ (k − 1)] ÷ [SSW ÷ (N − k)]\nη² = SSB ÷ (SSB + SSW)',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 7.4.3.3 The ANOVA table and tests of hypotheses about means',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section4/prc433.htm',
    },
  ],
  inputs: {
    groups: f.list({
      label: 'Groups',
      help: 'One group per line, such as “Control: 4, 5, 6”.',
      of: f.text({ label: 'Group', maxLength: 2000 }),
      min: 2,
      max: 20,
    }),
    alpha,
  },
  outputs: {
    pValue,
    conclusion: verdictField,
    statistic: out('F statistic'),
    critical: out('Critical F'),
    dfBetween: f.integer({ label: 'Degrees of freedom between' }),
    dfWithin: f.integer({ label: 'Degrees of freedom within' }),
    ssBetween: out('Sum of squares between'),
    ssWithin: out('Sum of squares within'),
    msBetween: out('Mean square between'),
    msWithin: out('Mean square within'),
    etaSquared: out('Eta squared (η²)'),
    summary: f.table({
      label: 'Group summaries',
      columns: {
        group: f.text({ label: 'Group' }),
        n: f.integer({ label: 'n' }),
        mean: out('Mean'),
        sd: out('Std. deviation'),
      },
    }),
  },
  chart: { type: 'bar', table: 'summary', x: 'group', y: ['mean'], title: 'Group means' },
  compute: ({ groups, alpha }) => {
    const data = groups.map((line, i) => {
      const at = line.indexOf(':');
      const name = (at >= 0 ? line.slice(0, at).trim().slice(0, 40) : '') || `Group ${i + 1}`;
      const xs = readNumbers(line.slice(at + 1), 'groups');
      check(xs.length >= 2, `${name} needs at least two values.`, 'groups');
      return { name, xs, m: mean(xs) };
    });
    const k = data.length;
    const N = sum(data.map((g) => g.xs.length));
    check(N <= 3000, 'Use at most 3,000 values in total.', 'groups');
    const grand = sum(data.map((g) => g.m * g.xs.length)) / N;
    let ssBetween = 0;
    let ssWithin = 0;
    for (const g of data) {
      ssBetween += g.xs.length * (g.m - grand) ** 2;
      for (const x of g.xs) ssWithin += (x - g.m) ** 2;
    }
    check(
      ssWithin > N * (Math.abs(grand) * 1e-13) ** 2,
      'Values within each group must vary.',
      'groups',
    );
    const dfBetween = k - 1;
    const dfWithin = N - k;
    const msBetween = ssBetween / dfBetween;
    const msWithin = ssWithin / dfWithin;
    const statistic = msBetween / msWithin;
    const p = fSf(statistic, dfBetween, dfWithin);
    return {
      pValue: p,
      conclusion: verdict(p, alpha),
      statistic,
      critical: fIsf(alpha, dfBetween, dfWithin),
      dfBetween,
      dfWithin,
      ssBetween,
      ssWithin,
      msBetween,
      msWithin,
      etaSquared: ssBetween / (ssBetween + ssWithin),
      summary: data.map((g) => ({ group: g.name, n: g.xs.length, mean: g.m, sd: stdev(g.xs) })),
    };
  },
  examples: [
    {
      title: 'Three fertilizers',
      inputs: {
        groups: ['A: 6, 8, 4, 5, 3, 4', 'B: 8, 12, 9, 11, 6, 8', 'C: 13, 9, 11, 8, 7, 12'],
      },
      outputs: {
        statistic: 9.264705882,
        pValue: 0.002398777329,
        ssBetween: 84,
        ssWithin: 68,
        etaSquared: 0.5526315789,
        dfBetween: 2,
        dfWithin: 15,
        critical: 3.682320344,
        summary: [{ mean: 5 }, { mean: 9 }, { mean: 10 }],
      },
    },
    {
      title: 'Unequal group sizes',
      inputs: { groups: ['20 22 19', '21 23 22 20 24', '18 21 20 19'] },
      outputs: {
        statistic: 3.336864407,
        pValue: 0.08237886707,
        conclusion: 'Not significant at α = 0.05',
      },
    },
  ],
  refusals: [{ inputs: { groups: ['1, 1', '2, 2'] }, message: 'must vary' }],
});

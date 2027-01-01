import { check, defineFormula, f } from 'formulast';
import { confidence, out } from '../_shared/common';
import { normIsf } from '../_shared/dist';
import { count, maybe, zP } from '../_shared/inference';

export default defineFormula({
  title: 'Odds ratio and relative risk',
  summary: 'Compares how often an outcome occurs in two groups, with confidence intervals.',
  about:
    'Enter the number of subjects with and without the outcome in an exposed (or treated) group and a comparison group. Relative risk divides one group’s risk by the other’s, the odds ratio does the same with odds, and the risk difference subtracts them. Relative risk and risk difference need risks measured directly, as in a cohort study or trial; for case-control data only the odds ratio applies. Intervals for the ratios use the log (Woolf and Katz) method and the risk difference uses the Wald method. When a cell is zero, 0.5 is added to every cell for the two ratios. An association alone doesn’t show cause.',
  tags: [
    'odds ratio',
    'relative risk',
    'risk ratio',
    'risk difference',
    'number needed to treat',
    'nnt',
    '2x2 table',
    'epidemiology',
    'how much higher is the risk',
  ],
  equation:
    'OR = ad ÷ bc; SE(ln OR) = √(1/a + 1/b + 1/c + 1/d)\nRR = [a ÷ (a + b)] ÷ [c ÷ (c + d)]; SE(ln RR) = √(1/a − 1/(a + b) + 1/c − 1/(c + d))\nRD = p₁ − p₂; SE = √(p₁(1 − p₁)/n₁ + p₂(1 − p₂)/n₂)',
  sources: [
    {
      title:
        'B. Woolf, On estimating the relation between blood group and disease, Annals of Human Genetics 19 (1955)',
    },
    { title: 'D. G. Altman, Practical Statistics for Medical Research (1991)' },
    {
      title: 'statsmodels reference: Table2x2',
      url: 'https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.Table2x2.html',
    },
  ],
  inputs: {
    a: count('Exposed, with outcome', 1e9),
    b: count('Exposed, without outcome', 1e9),
    c: count('Comparison, with outcome', 1e9),
    d: count('Comparison, without outcome', 1e9),
    level: confidence,
  },
  outputs: {
    oddsRatio: out('Odds ratio'),
    orLow: out('Odds ratio, lower bound'),
    orHigh: out('Odds ratio, upper bound'),
    pValue: out('p-value for the odds ratio'),
    relativeRisk: out('Relative risk'),
    rrLow: out('Relative risk, lower bound'),
    rrHigh: out('Relative risk, upper bound'),
    risk1: f.percent({ label: 'Risk in exposed group' }),
    risk2: f.percent({ label: 'Risk in comparison group' }),
    difference: f.number({ label: 'Risk difference', unit: 'pts' }),
    rdLow: f.number({ label: 'Risk difference, lower bound', unit: 'pts' }),
    rdHigh: f.number({ label: 'Risk difference, upper bound', unit: 'pts' }),
    nnt: maybe(
      'Number needed for one extra outcome',
      '1 ÷ |risk difference|, often called NNT or NNH.',
    ),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: ({ a, b, c, d, level }) => {
    const n1 = a + b;
    const n2 = c + d;
    check(n1 > 0, 'The exposed group needs at least one subject.', 'a');
    check(n2 > 0, 'The comparison group needs at least one subject.', 'c');
    check(
      a + c > 0 && b + d > 0,
      'Both outcomes must occur at least once across the groups.',
      a + c ? 'b' : 'a',
    );
    const z = normIsf((1 - level / 100) / 2);
    const zero = a * b * c * d === 0;
    const h = zero ? 0.5 : 0;
    const [A, B, C, D] = [a + h, b + h, c + h, d + h];
    const lor = Math.log((A * D) / (B * C));
    const seOr = Math.sqrt(1 / A + 1 / B + 1 / C + 1 / D);
    const lrr = Math.log(A / (A + B) / (C / (C + D)));
    const seRr = Math.sqrt(1 / A - 1 / (A + B) + 1 / C - 1 / (C + D));
    const p1 = a / n1;
    const p2 = c / n2;
    const rd = p1 - p2;
    const seRd = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
    return {
      oddsRatio: Math.exp(lor),
      orLow: Math.exp(lor - z * seOr),
      orHigh: Math.exp(lor + z * seOr),
      pValue: zP(lor / seOr, 'two'),
      relativeRisk: Math.exp(lrr),
      rrLow: Math.exp(lrr - z * seRr),
      rrHigh: Math.exp(lrr + z * seRr),
      risk1: 100 * p1,
      risk2: 100 * p2,
      difference: 100 * rd,
      rdLow: 100 * Math.max(-1, rd - z * seRd),
      rdHigh: 100 * Math.min(1, rd + z * seRd),
      nnt: a * n2 === c * n1 ? null : 1 / Math.abs(rd),
      note: zero ? 'A cell is zero, so 0.5 was added to each cell for the ratios.' : null,
    };
  },
  examples: [
    {
      title: 'Cohort with higher risk',
      inputs: { a: 30, b: 70, c: 15, d: 85 },
      outputs: {
        oddsRatio: 2.428571429,
        orLow: 1.210999209,
        orHigh: 4.870324555,
        pValue: 0.01244762952,
        relativeRisk: 2,
        rrLow: 1.148877813,
        rrHigh: 3.481658324,
        difference: 15,
        rdLow: 3.613638193,
        rdHigh: 26.38636181,
        nnt: 6.666666667,
      },
    },
    {
      title: 'Protective effect at 99%',
      inputs: { a: 12, b: 188, c: 30, d: 170, level: 99 },
      outputs: {
        oddsRatio: 0.3617021277,
        orLow: 0.1439893023,
        orHigh: 0.9085982575,
        pValue: 0.004456747393,
        relativeRisk: 0.4,
        rrLow: 0.1724663628,
        rrHigh: 0.927717135,
        difference: -9,
        rdLow: -16.81075376,
        rdHigh: -1.189246243,
        nnt: 11.11111111,
      },
    },
    {
      title: 'No events in one group',
      inputs: { a: 0, b: 20, c: 5, d: 15 },
      outputs: {
        oddsRatio: (0.5 * 15.5) / (20.5 * 5.5),
        relativeRisk: 0.5 / 5.5,
        difference: -25,
        nnt: 4,
      },
    },
  ],
  refusals: [{ inputs: { a: 0, b: 10, c: 0, d: 10 }, message: 'Both outcomes' }],
});

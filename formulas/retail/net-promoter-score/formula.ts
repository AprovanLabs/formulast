import { check, defineFormula, f } from 'formulast';
import { pct } from '../_shared/fields';

const Z = { c90: 1.6448536269514722, c95: 1.959963984540054, c99: 2.5758293035489004 };
const group = (label: string, help: string) =>
  f.integer({ label, help, min: 0, max: 1e9, default: 0, when: { entry: 'counts' } });

export default defineFormula({
  title: 'Net promoter score',
  summary:
    'Scores survey answers from −100 to 100 and gives the margin of error around the result.',
  about:
    'Net promoter score comes from asking how likely someone is to recommend you, on a scale of 0 to 10. Answers of 9 and 10 are promoters, 7 and 8 passives, and 0 to 6 detractors. The score is the percentage of promoters minus the percentage of detractors. With a few hundred answers the uncertainty is often ten points or more either way. The default interval uses the adjusted Wald method recommended by Rocks, which adds a little weight to each group and so sits slightly toward zero. It reflects sampling noise only and can’t correct for who chose to respond.',
  tags: [
    'nps',
    'net promoter score',
    'customer satisfaction',
    'promoters detractors',
    'nps margin of error',
    'survey',
    'how to calculate nps',
  ],
  equation:
    'NPS = 100 × (promoters − detractors) ÷ responses\nvariance = p + d − (p − d)²\nmargin of error = z × √(variance ÷ n)\nadjusted Wald: add 0.75 to promoters and detractors and 1.5 to passives',
  sources: [
    {
      title:
        'Rocks, “Interval Estimation for the Net Promoter Score,” The American Statistician, 2016',
      url: 'https://arxiv.org/abs/1601.07235',
    },
  ],
  inputs: {
    entry: f.choice({
      label: 'Enter',
      default: 'counts',
      options: { counts: 'Group counts', scores: 'Individual scores' },
    }),
    promoters: group('Promoters', 'Scored 9 or 10.'),
    passives: group('Passives', 'Scored 7 or 8.'),
    detractors: group('Detractors', 'Scored 0 to 6.'),
    scores: f.list({
      label: 'Scores from 0 to 10',
      of: f.integer({ label: 'Score', min: 0, max: 10 }),
      max: 1000,
      default: [],
      when: { entry: 'scores' },
    }),
    level: f.choice({
      label: 'Confidence level',
      default: 'c95',
      options: { c90: '90%', c95: '95%', c99: '99%' },
      advanced: true,
    }),
    method: f.choice({
      label: 'Interval method',
      default: 'adjusted',
      options: { adjusted: 'Adjusted Wald', wald: 'Plain Wald' },
      advanced: true,
    }),
  },
  outputs: {
    score: f.number({ label: 'Net promoter score', decimals: 1 }),
    moe: f.number({ label: 'Margin of error', unit: 'points', decimals: 1 }),
    low: f.number({ label: 'Lower bound', decimals: 1 }),
    high: f.number({ label: 'Upper bound', decimals: 1 }),
    responses: f.integer({ label: 'Responses' }),
    promoterShare: pct('Promoters'),
    passiveShare: pct('Passives'),
    detractorShare: pct('Detractors'),
  },
  compute: (i) => {
    let [P, N, D] = [i.promoters, i.passives, i.detractors];
    if (i.entry === 'scores') {
      P = i.scores.filter((s) => s >= 9).length;
      D = i.scores.filter((s) => s <= 6).length;
      N = i.scores.length - P - D;
    }
    const n = P + N + D;
    check(n > 0, 'Enter at least one response.', i.entry === 'scores' ? 'scores' : 'promoters');
    const adj = i.method === 'adjusted';
    const m = adj ? n + 3 : n;
    const p = (P + (adj ? 0.75 : 0)) / m;
    const d = (D + (adj ? 0.75 : 0)) / m;
    const c = p - d;
    const e = Z[i.level] * Math.sqrt(Math.max(0, p + d - c * c) / m);
    return {
      score: (100 * (P - D)) / n,
      moe: 100 * e,
      low: Math.max(-100, 100 * (c - e)),
      high: Math.min(100, 100 * (c + e)),
      responses: n,
      promoterShare: (100 * P) / n,
      passiveShare: (100 * N) / n,
      detractorShare: (100 * D) / n,
    };
  },
  examples: [
    {
      title: 'Quarterly customer survey',
      inputs: { promoters: 120, passives: 50, detractors: 30 },
      outputs: { score: 45, moe: 10.19955619, low: 34.13541918, high: 54.53453156, responses: 200 },
    },
    {
      title: 'Same survey, plain Wald interval',
      inputs: { promoters: 120, passives: 50, detractors: 30, method: 'wald' },
      outputs: { moe: 10.25475184, low: 34.74524816, high: 55.25475184 },
    },
    {
      title: 'Ten individual scores',
      inputs: { entry: 'scores', scores: [10, 9, 9, 8, 7, 6, 10, 3, 9, 10] },
      outputs: { score: 40, moe: 43.35481074, low: -12.58557997, high: 74.12404151 },
    },
    {
      title: 'Small sample at 90%',
      inputs: { promoters: 8, detractors: 2, level: 'c90' },
      outputs: { score: 60, moe: 37.38609964, low: 8.767746514, high: 83.53994579 },
    },
  ],
  refusals: [{ inputs: {}, message: 'at least one' }],
});

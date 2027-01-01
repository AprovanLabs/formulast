import { check, defineFormula, f } from 'formulast';
import { name, named } from '../_shared/common';

const item = name('Item');
const ten = (label: string, help?: string) => f.number({ label, help, min: 0, max: 10 });
const weight = (label: string) => f.number({ label, min: 0, max: 100 });

const RICE = [
  { item: 'Shorter signup form', reach: 450, impact: 3, confidence: 100, effort: 2 },
  { item: 'Bulk export', reach: 2000, impact: 1, confidence: 80, effort: 4 },
  { item: 'Account migration', reach: 800, impact: 2, confidence: 50, effort: 1 },
];
const ICE = [
  { item: 'Annual plan discount', impact: 7, confidence: 6, ease: 8 },
  { item: 'Referral rewards', impact: 8, confidence: 4, ease: 5 },
  { item: 'Onboarding emails', impact: 5, confidence: 8, ease: 9 },
];
const WSJF = [
  { item: 'Single sign-on', value: 13, urgency: 8, risk: 5, size: 13 },
  { item: 'Faster search', value: 8, urgency: 5, risk: 3, size: 5 },
  { item: 'Audit log', value: 3, urgency: 8, risk: 13, size: 8 },
];

export default defineFormula({
  title: 'Prioritization score',
  summary: 'Ranks a backlog of ideas by RICE, ICE, or weighted shortest job first.',
  about:
    'RICE multiplies reach, impact, and confidence and divides by effort in person-months. Its usual impact scale runs from 0.25 for minimal to 3 for massive. ICE combines impact, confidence, and ease, each scored out of 10; teams either multiply the three or average them. Weighted shortest job first adds business value, time criticality, and risk reduction or opportunity enablement into a cost of delay, then divides by job size. Scores only compare items scored the same way, and they leave out dependencies between items.',
  tags: [
    'rice score',
    'ice score',
    'wsjf',
    'weighted shortest job first',
    'backlog prioritization',
    'cost of delay',
    'roadmap',
    'what should we build first',
  ],
  equation:
    'RICE = reach × impact × confidence ÷ effort\nICE = impact × confidence × ease, or their average\nWSJF = (value + time criticality + risk reduction) ÷ job size',
  sources: [
    {
      title: 'Sean McBride, RICE: Simple prioritization for product managers, Intercom',
      url: 'https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/',
    },
    {
      title: 'Scaled Agile, Weighted Shortest Job First',
      url: 'https://framework.scaledagile.com/wsjf',
    },
  ],
  inputs: {
    method: f.choice({
      label: 'Method',
      options: { rice: 'RICE', ice: 'ICE', wsjf: 'WSJF' },
      default: 'rice',
      help: 'Only the backlog for this method is ranked.',
    }),
    rice: f.table({
      label: 'Backlog',
      max: 100,
      default: [],
      when: { method: 'rice' },
      columns: {
        item,
        reach: f.number({ label: 'Reach', min: 0, max: 1e10, help: 'People reached per period.' }),
        impact: f.number({ label: 'Impact', min: 0, max: 100, help: 'Usually 0.25 to 3.' }),
        confidence: f.percent({ label: 'Confidence', min: 0, max: 100, default: 80 }),
        effort: f.number({ label: 'Effort', unit: 'person-months', min: 0.01, max: 1e5 }),
      },
    }),
    ice: f.table({
      label: 'Backlog',
      max: 100,
      default: [],
      when: { method: 'ice' },
      columns: {
        item,
        impact: ten('Impact'),
        confidence: ten('Confidence'),
        ease: ten('Ease', 'Higher means easier.'),
      },
    }),
    iceMath: f.choice({
      label: 'Combine ICE scores by',
      options: { product: 'Multiplying', average: 'Averaging' },
      default: 'product',
      when: { method: 'ice' },
    }),
    wsjf: f.table({
      label: 'Backlog',
      max: 100,
      default: [],
      when: { method: 'wsjf' },
      columns: {
        item,
        value: weight('Business value'),
        urgency: weight('Time criticality'),
        risk: weight('Risk reduction'),
        size: f.number({ label: 'Job size', min: 0.1, max: 100 }),
      },
    }),
  },
  outputs: {
    top: f.text({ label: 'Top priority' }),
    topScore: f.number({ label: 'Top score' }),
    ranking: f.table({
      label: 'Ranking',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        item: f.text({ label: 'Item' }),
        score: f.number({ label: 'Score' }),
        delay: f.optional(f.number({ label: 'Cost of delay' })),
      },
    }),
  },
  compute: ({ method, rice, ice, iceMath, wsjf }) => {
    check(
      { rice, ice, wsjf }[method].length > 0,
      `Add at least one item to the ${method.toUpperCase()} backlog, or choose the method your items were scored for.`,
      method,
    );
    const rows: { item: string; score: number; delay: number | null }[] =
      method === 'rice'
        ? rice.map((r) => ({
            item: r.item,
            score: (r.reach * r.impact * (r.confidence / 100)) / r.effort,
            delay: null,
          }))
        : method === 'ice'
          ? ice.map((r) => ({
              item: r.item,
              score:
                iceMath === 'product'
                  ? r.impact * r.confidence * r.ease
                  : (r.impact + r.confidence + r.ease) / 3,
              delay: null,
            }))
          : wsjf.map((r) => {
              const delay = r.value + r.urgency + r.risk;
              return { item: r.item, score: delay / r.size, delay };
            });
    const sorted = rows
      .map((r, i) => ({ ...r, item: named(r.item, i), i }))
      .sort((a, b) => b.score - a.score || a.i - b.i);
    const ranking: { rank: number; item: string; score: number; delay: number | null }[] = [];
    sorted.forEach((r, i) => {
      const rank = i > 0 && r.score === sorted[i - 1].score ? ranking[i - 1].rank : i + 1;
      ranking.push({ rank, item: r.item, score: r.score, delay: r.delay });
    });
    return { top: ranking[0].item, topScore: ranking[0].score, ranking };
  },
  examples: [
    {
      title: 'RICE for three product ideas',
      inputs: { rice: RICE },
      outputs: {
        top: 'Account migration',
        ranking: [{ score: 800 }, { score: 675 }, { score: 400 }],
      },
    },
    {
      title: 'ICE by multiplying',
      inputs: { method: 'ice', ice: ICE },
      outputs: {
        top: 'Onboarding emails',
        ranking: [{ score: 360 }, { score: 336 }, { score: 160 }],
      },
    },
    {
      title: 'ICE by averaging, with a tie',
      inputs: {
        method: 'ice',
        iceMath: 'average',
        ice: [
          { item: 'Chat widget', impact: 6, confidence: 6, ease: 6 },
          { item: 'Free trial', impact: 9, confidence: 5, ease: 4 },
          { item: 'Dark mode', impact: 3, confidence: 3, ease: 3 },
        ],
      },
      outputs: {
        ranking: [
          { rank: 1, score: 6 },
          { rank: 1, score: 6 },
          { rank: 3, score: 3 },
        ],
      },
    },
    {
      title: 'WSJF for a release',
      inputs: { method: 'wsjf', wsjf: WSJF },
      outputs: {
        top: 'Faster search',
        ranking: [
          { score: 3.2, delay: 16 },
          { score: 3, delay: 24 },
          { score: 2, delay: 26 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: {}, message: 'RICE backlog' },
    { inputs: { wsjf: WSJF }, message: 'RICE backlog' },
    { inputs: { method: 'ice', rice: RICE }, message: 'ICE backlog' },
  ],
});

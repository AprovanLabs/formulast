import { check, defineFormula, f, sum } from 'formulast';
import { num, pct, text } from '../_shared/fields';

const hhi = (s: number[]) => sum(s.map((x) => x * x));
const top = (s: number[], k: number) =>
  sum(
    s
      .slice()
      .sort((x, y) => y - x)
      .slice(0, k),
  );

export default defineFormula({
  title: 'Market concentration',
  summary:
    'Measures how concentrated a market is with the Herfindahl-Hirschman index, before and after a merger.',
  about:
    'The Herfindahl-Hirschman index adds up the squares of every firm’s market share in percent, from near 0 to 10,000 for a monopoly. Enter shares or sales; sales are turned into shares. Mark two or more firms to see the effect of combining them, assuming shares otherwise stay put. The thresholds start at the 2023 US Merger Guidelines, which presume harm when the index after a merger exceeds 1,800 and rises by more than 100, or when the merged firm holds over 30% and the rise exceeds 100. Change them for other jurisdictions. Shares left unlisted count as too small to add anything.',
  tags: [
    'hhi',
    'herfindahl hirschman index',
    'herfindahl',
    'concentration ratio',
    'cr4',
    'merger analysis',
    'antitrust',
    'market share',
    'how concentrated is a market',
  ],
  equation:
    'HHI = Σ sᵢ² (shares in percent)\nΔHHI = 2 × s₁ × s₂ for two merging firms\nCR4 = sum of the four largest shares\nequivalent firms = 10,000 ÷ HHI',
  sources: [
    {
      title: 'US Department of Justice, Herfindahl-Hirschman Index',
      url: 'https://www.justice.gov/atr/herfindahl-hirschman-index',
    },
    {
      title: 'US DOJ and FTC, Merger Guidelines (2023), Guideline 1',
      url: 'https://www.justice.gov/atr/2023-merger-guidelines',
    },
  ],
  caution:
    'A screening measure only. Competition authorities also weigh market definition, entry, and other evidence.',
  inputs: {
    basis: f.choice({
      label: 'Figures given as',
      default: 'share',
      options: { share: 'Market shares in percent', sales: 'Sales or output' },
    }),
    firms: f.table({
      label: 'Firms',
      min: 1,
      max: 100,
      columns: {
        firm: f.text({ label: 'Firm', maxLength: 40, default: '' }),
        size: f.number({
          label: 'Share (%)',
          min: 0,
          max: 100,
          follows: { basis: { sales: { label: 'Sales', max: 1e12 } } },
        }),
        merges: f.boolean({ label: 'Merges', default: false }),
      },
    }),
    high: f.number({
      label: 'Highly concentrated above',
      min: 0,
      max: 10000,
      default: 1800,
      advanced: true,
    }),
    rise: f.number({
      label: 'Significant increase above',
      min: 0,
      max: 10000,
      default: 100,
      advanced: true,
    }),
    dominant: f.percent({
      label: 'Large merged share above',
      min: 0,
      max: 100,
      default: 30,
      advanced: true,
    }),
  },
  outputs: {
    before: num('HHI', 0),
    after: f.optional(num('HHI after merger', 0)),
    increase: f.optional(num('Increase in HHI', 0)),
    mergedShare: f.optional(pct('Merged firm’s share', 1)),
    screen: text('Assessment'),
    cr4: pct('Four-firm concentration ratio', 1),
    cr4After: f.optional(pct('Four-firm ratio after merger', 1)),
    cr8: pct('Eight-firm concentration ratio', 1),
    equivalent: num('Equivalent number of equal firms', 1),
    lead: text('Lead'),
    shares: f.table({
      label: 'Shares',
      columns: { firm: text('Firm'), share: pct('Share', 1), points: num('HHI points', 0) },
    }),
  },
  headline: 'lead',
  chart: { type: 'bar', table: 'shares', x: 'firm', y: ['share'], title: 'Market shares' },
  compute: ({ basis, firms, high, rise, dominant }) => {
    const total = sum(firms.map((r) => r.size));
    check(total > 0, 'Enter at least one firm with a positive size.', 'firms');
    if (basis === 'share')
      check(
        total <= 100.5,
        `Shares add up to ${Math.round(total * 100) / 100}%. Keep the total at or below 100%.`,
        'firms',
      );
    const s = firms.map((r) => (basis === 'share' ? r.size : (r.size / total) * 100));
    const before = hhi(s);
    const level = before > high ? 'Highly concentrated' : 'Not highly concentrated';
    const shares = firms
      .map((r, k) => ({ firm: r.firm.trim() || `Firm ${k + 1}`, share: s[k], points: s[k] ** 2 }))
      .sort((x, y) => y.share - x.share);
    const common = { before, cr4: top(s, 4), cr8: top(s, 8), equivalent: 10000 / before, shares };
    const joining = s.filter((_, k) => firms[k].merges);
    check(joining.length !== 1, 'Mark at least two firms to merge, or none.', 'firms');
    if (!joining.length)
      return {
        ...common,
        after: null,
        increase: null,
        mergedShare: null,
        cr4After: null,
        screen: level,
        lead: 'before',
      };
    const merged = sum(joining);
    const rest = [...s.filter((_, k) => !firms[k].merges), merged];
    const after = hhi(rest);
    const increase = after - before;
    const big = increase > rise;
    const screen =
      big && after > high
        ? 'Flagged: large increase in a highly concentrated market'
        : big && merged > dominant
          ? 'Flagged: large increase and a large merged share'
          : 'Below the screening thresholds';
    return {
      ...common,
      after,
      increase,
      mergedShare: merged,
      cr4After: top(rest, 4),
      screen,
      lead: 'after',
    };
  },
  examples: [
    {
      title: 'Two mid-sized rivals merge',
      inputs: {
        firms: [
          { firm: 'Alder', size: 30 },
          { firm: 'Birch', size: 25, merges: true },
          { firm: 'Cedar', size: 20, merges: true },
          { firm: 'Elm', size: 15 },
          { firm: 'Fir', size: 10 },
        ],
      },
      outputs: {
        before: 2250,
        after: 3250,
        increase: 1000,
        mergedShare: 45,
        cr4: 90,
        cr4After: 100,
        screen: 'Flagged: large increase in a highly concentrated market',
      },
    },
    {
      title: 'Justice Department example',
      inputs: { firms: [{ size: 30 }, { size: 30 }, { size: 20 }, { size: 20 }] },
      outputs: { before: 2600, after: null, screen: 'Highly concentrated', equivalent: 3.8462 },
      tolerance: 0.001,
    },
    {
      title: 'From sales, with a large merged share',
      inputs: {
        basis: 'sales',
        firms: [
          { size: 220, merges: true },
          { size: 100, merges: true },
          { size: 100 },
          { size: 100 },
          { size: 100 },
          { size: 100 },
          { size: 100 },
          { size: 90 },
          { size: 90 },
        ],
      },
      outputs: {
        before: 1246,
        after: 1686,
        increase: 440,
        mergedShare: 32,
        cr8: 91,
        screen: 'Flagged: large increase and a large merged share',
      },
    },
  ],
  refusals: [
    { inputs: { firms: [{ size: 70 }, { size: 50 }] }, message: 'Shares add up' },
    { inputs: { firms: [{ size: 50, merges: true }, { size: 50 }] }, message: 'at least two' },
  ],
});

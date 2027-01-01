import { check, defineFormula, f, sum } from 'formulast';
import { amount, MAX, money, num, owed, signed } from '../_shared/fields';

const MODELS = {
  public: { weights: [1.2, 1.4, 3.3, 0.6, 0.999], low: 1.81, high: 2.99 },
  private: { weights: [0.717, 0.847, 3.107, 0.42, 0.998], low: 1.23, high: 2.9 },
  general: { weights: [6.56, 3.26, 6.72, 1.05], low: 1.1, high: 2.6 },
};

export default defineFormula({
  title: 'Altman Z-score',
  summary: 'Scores a public or private company’s bankruptcy risk from its financial statements.',
  about:
    'Edward Altman’s Z-score blends a few financial ratios into one measure of distress, where lower means riskier. Pick the model that fits. The original suits listed manufacturers and uses the market value of equity. The private model swaps in book value, taken here as total assets minus total liabilities. The general model drops sales and suits service firms and other non-manufacturers. Use one balance sheet date and a full year of EBIT and sales. The public model weights sales by 0.999, as in the original study, where many sources round to 1.0 or 0.99. A score exactly on a boundary counts as gray. The models fit banks, insurers, and young loss-making companies poorly.',
  tags: [
    'z score',
    'altman',
    'bankruptcy risk',
    'financial distress',
    'credit risk',
    'insolvency',
    'solvency',
    'z-score private company',
    'is this company going bankrupt',
  ],
  equation:
    'X1 = (current assets − current liabilities) ÷ total assets\nX2 = retained earnings ÷ total assets\nX3 = EBIT ÷ total assets\nX4 = equity ÷ total liabilities\nX5 = sales ÷ total assets\npublic: Z = 1.2X1 + 1.4X2 + 3.3X3 + 0.6X4 + 0.999X5 (gray 1.81 to 2.99)\nprivate: Z′ = 0.717X1 + 0.847X2 + 3.107X3 + 0.420X4 + 0.998X5 (gray 1.23 to 2.90)\ngeneral: Z″ = 6.56X1 + 3.26X2 + 6.72X3 + 1.05X4 (gray 1.10 to 2.60)',
  sources: [
    {
      title:
        'Edward I. Altman, Financial Ratios, Discriminant Analysis and the Prediction of Corporate Bankruptcy, Journal of Finance (1968)',
    },
    {
      title:
        'Edward I. Altman, Predicting Financial Distress of Companies: Revisiting the Z-Score and ZETA Models (2000)',
      url: 'https://web.archive.org/web/20191020190339/http://pages.stern.nyu.edu/~ealtman/Zscores.pdf',
    },
    {
      title:
        'BDO Hong Kong, Assessing Financial Distress: The Altman Z-Score, Apercu (December 2016)',
      url: 'https://www.bdo.com.hk/getattachment/Insights/Publications/Apercu/APERCU_DEC-010517-HI.pdf.aspx?lang=en-GB',
    },
  ],
  caution:
    'A rough screen built on historical samples. It can misjudge a company and is not investment, credit, or legal advice.',
  inputs: {
    model: f.choice({
      label: 'Company type',
      options: {
        public: 'Public manufacturer',
        private: 'Private manufacturer',
        general: 'Non-manufacturer',
      },
      default: 'public',
    }),
    currentAssets: amount('Current assets'),
    currentLiabilities: amount('Current liabilities'),
    assets: owed('Total assets'),
    liabilities: owed('Total liabilities'),
    retained: signed('Retained earnings', 'Use a negative number for an accumulated deficit.'),
    ebit: signed('EBIT', 'Earnings before interest and taxes for a full year.'),
    marketValue: f.optional(
      f.money({
        label: 'Market value of equity',
        help: 'Share price times shares outstanding, plus the value of any preferred stock.',
        min: 0,
        max: MAX,
        when: { model: 'public' },
      }),
    ),
    sales: f.optional(
      f.money({
        label: 'Annual sales',
        min: 0,
        max: MAX,
        when: { model: ['public', 'private'] },
      }),
    ),
  },
  outputs: {
    score: num('Altman Z-score', 2),
    zone: f.choice({
      label: 'Zone',
      options: { safe: 'Safe', gray: 'Gray', distress: 'Distress' },
    }),
    reading: f.text({ label: 'Reading' }),
    workingCapital: money('Working capital'),
    equity: f.money({
      label: 'Market value of equity used',
      follows: {
        model: {
          private: { label: 'Book value of equity used' },
          general: { label: 'Book value of equity used' },
        },
      },
    }),
    parts: f.table({
      label: 'What makes up the score',
      columns: {
        name: f.text({ label: 'Ratio' }),
        ratio: num('Value', 3),
        weight: f.number({ label: 'Weight' }),
        points: num('Points', 3),
      },
    }),
  },
  compute: (i) => {
    check(
      i.currentAssets <= i.assets,
      'Current assets can’t exceed total assets.',
      'currentAssets',
    );
    check(
      i.currentLiabilities <= i.liabilities,
      'Current liabilities can’t exceed total liabilities.',
      'currentLiabilities',
    );
    const { weights, low, high } = MODELS[i.model];
    let equity = i.assets - i.liabilities;
    if (i.model === 'public') {
      check(i.marketValue !== null, 'Enter the market value of equity.', 'marketValue');
      equity = i.marketValue;
    }
    const workingCapital = i.currentAssets - i.currentLiabilities;
    const ratios: [string, number][] = [
      ['Working capital ÷ assets', workingCapital / i.assets],
      ['Retained earnings ÷ assets', i.retained / i.assets],
      ['EBIT ÷ assets', i.ebit / i.assets],
      ['Equity ÷ liabilities', equity / i.liabilities],
    ];
    if (i.model !== 'general') {
      check(i.sales !== null, 'Enter annual sales.', 'sales');
      ratios.push(['Sales ÷ assets', i.sales / i.assets]);
    }
    const parts = ratios.map(([name, ratio], k) => ({
      name,
      ratio,
      weight: weights[k],
      points: ratio * weights[k],
    }));
    const score = sum(parts.map((p) => p.points));
    const lo = low.toFixed(2);
    const hi = high.toFixed(2);
    const zone: 'distress' | 'safe' | 'gray' =
      score < low ? 'distress' : score > high ? 'safe' : 'gray';
    return {
      score,
      zone,
      reading:
        zone === 'distress'
          ? `Below ${lo}: in the range associated with higher bankruptcy risk.`
          : zone === 'safe'
            ? `Above ${hi}: in the range associated with lower bankruptcy risk.`
            : `Between ${lo} and ${hi}: the model gives no clear signal.`,
      workingCapital,
      equity,
      parts,
    };
  },
  examples: [
    {
      title: 'Healthy public manufacturer',
      inputs: {
        model: 'public',
        currentAssets: 4000000,
        currentLiabilities: 2000000,
        assets: 10000000,
        liabilities: 5000000,
        retained: 2500000,
        ebit: 1200000,
        marketValue: 9000000,
        sales: 11000000,
      },
      outputs: {
        score: 3.1649,
        zone: 'safe',
        workingCapital: 2000000,
        parts: [
          { points: 0.24 },
          { points: 0.35 },
          { points: 0.396 },
          { points: 1.08 },
          { points: 1.0989 },
        ],
      },
    },
    {
      title: 'Same figures, private model',
      inputs: {
        model: 'private',
        currentAssets: 4000000,
        currentLiabilities: 2000000,
        assets: 10000000,
        liabilities: 5000000,
        retained: 2500000,
        ebit: 1200000,
        sales: 11000000,
      },
      outputs: { score: 2.24579, zone: 'gray', equity: 5000000 },
    },
    {
      title: 'Same figures, non-manufacturer model',
      inputs: {
        model: 'general',
        currentAssets: 4000000,
        currentLiabilities: 2000000,
        assets: 10000000,
        liabilities: 5000000,
        retained: 2500000,
        ebit: 1200000,
      },
      outputs: {
        score: 3.9834,
        zone: 'safe',
        parts: [{ points: 1.312 }, { points: 0.815 }, { points: 0.8064 }, { points: 1.05 }],
      },
    },
    {
      title: 'Public manufacturer in distress',
      inputs: {
        currentAssets: 60000000,
        currentLiabilities: 40000000,
        assets: 160000000,
        liabilities: 120000000,
        retained: 8000000,
        ebit: 20000000,
        marketValue: 80000000,
        sales: 60000000,
      },
      outputs: { score: 1.407125, zone: 'distress' },
    },
    {
      title: 'Small private manufacturer',
      inputs: {
        model: 'private',
        currentAssets: 1500000,
        currentLiabilities: 1000000,
        assets: 4000000,
        liabilities: 2200000,
        retained: 600000,
        ebit: 300000,
        sales: 4000000,
      },
      outputs: { score: 1.79133636, zone: 'gray' },
    },
    {
      title: 'Struggling service firm',
      inputs: {
        model: 'general',
        currentAssets: 500000,
        currentLiabilities: 900000,
        assets: 3000000,
        liabilities: 2600000,
        retained: -400000,
        ebit: 50000,
      },
      outputs: { score: -1.03579487, zone: 'distress', workingCapital: -400000 },
    },
  ],
  refusals: [
    {
      inputs: {
        currentAssets: 100,
        currentLiabilities: 50,
        assets: 500,
        liabilities: 200,
        retained: 50,
        ebit: 40,
        sales: 600,
      },
      message: 'market value',
    },
    {
      inputs: {
        model: 'private',
        currentAssets: 100,
        currentLiabilities: 50,
        assets: 500,
        liabilities: 200,
        retained: 50,
        ebit: 40,
      },
      message: 'annual sales',
    },
    {
      inputs: {
        model: 'general',
        currentAssets: 600,
        currentLiabilities: 50,
        assets: 500,
        liabilities: 200,
        retained: 50,
        ebit: 40,
      },
      message: 'exceed total assets',
    },
  ],
});

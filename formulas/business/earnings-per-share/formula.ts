import { check, defineFormula, f, plural } from 'formulast';
import { extra, MAX, money, pct, signed } from '../_shared/fields';

const SHARES = 1e11;
const shares = (label: string, help?: string) => f.number({ label, help, decimals: 0 });

export default defineFormula({
  title: 'Earnings per share',
  summary: 'Works out basic and diluted earnings per share after preferred dividends and options.',
  about:
    'Basic EPS divides the earnings left for common shareholders by the weighted average shares outstanding. Diluted EPS shows the effect if options and convertibles became shares. Options use the treasury stock method: the cash from exercise is assumed to buy back shares at the average market price, and only the shortfall is added. Convertibles are added from most to least dilutive, and any that would raise EPS are left out. With zero or negative earnings, every instrument is left out. Give weighted average counts for the period. Participating securities, contingencies, and a separate control test on continuing operations are not modeled.',
  tags: [
    'eps',
    'diluted eps',
    'basic eps',
    'treasury stock method',
    'if-converted method',
    'antidilutive',
    'stock options',
    'convertible bonds',
    'ias 33',
    'how to calculate eps',
  ],
  equation:
    'earnings = net income − preferred dividends\nbasic EPS = earnings ÷ weighted average shares\nshares from options = options × (1 − exercise price ÷ market price), if in the money\ndiluted EPS = (earnings + add-backs) ÷ (shares + shares from options + converted shares)\na convertible counts only while add-back ÷ its shares < diluted EPS so far',
  sources: [
    {
      title: 'OpenStax, Principles of Accounting, Volume 1, 14.5: Earnings per share',
      url: 'https://openstax.org/books/principles-financial-accounting/pages/14-5-discuss-the-applicability-of-earnings-per-share-as-a-method-to-measure-performance',
    },
    {
      title: 'IFRS Foundation, IAS 33 Earnings per Share',
      url: 'https://www.ifrs.org/issued-standards/list-of-standards/ias-33-earnings-per-share/',
    },
    {
      title: 'OpenTuition, Earnings per share (IAS 33)',
      url: 'https://opentuition.com/acca/fr/notes/fr-19-earnings-per-share-ias-33/',
    },
  ],
  inputs: {
    netIncome: signed('Net income', 'For the period. Use a negative number for a loss.'),
    preferred: extra(
      'Preferred dividends',
      'Dividends for the period on cumulative preferred stock, declared or not, plus those declared on noncumulative stock.',
    ),
    shares: f.number({ label: 'Weighted average common shares', min: 1, max: SHARES }),
    options: f.table({
      label: 'Stock options and warrants',
      help: 'One row per exercise price. Use 0 for restricted stock units.',
      max: 30,
      default: [],
      columns: {
        count: f.number({ label: 'Shares under option', min: 1, max: SHARES }),
        strike: f.money({ label: 'Exercise price', min: 0, max: 1e7 }),
      },
    }),
    price: f.optional(
      f.money({
        label: 'Average market price per share',
        help: 'Over the period. Needed when options are listed.',
        min: 0.01,
        max: 1e7,
      }),
    ),
    convertibles: f.table({
      label: 'Convertible debt and preferred stock',
      max: 30,
      default: [],
      columns: {
        count: f.number({ label: 'Shares on conversion', min: 1, max: SHARES }),
        addBack: f.money({
          label: 'Earnings added back',
          help: 'After-tax interest or preferred dividends saved by converting.',
          min: 0,
          max: MAX,
          default: 0,
        }),
      },
    }),
  },
  outputs: {
    basic: money('Basic EPS'),
    diluted: money('Diluted EPS'),
    dilution: f.optional(pct('Reduction from dilution')),
    earnings: money('Earnings for common shareholders'),
    fromOptions: shares('Shares added by options'),
    fromConvertibles: shares('Shares added by convertibles'),
    dilutedShares: shares('Diluted shares'),
    dilutedEarnings: money('Earnings for diluted EPS'),
    note: f.optional(f.text({ label: 'Left out' })),
  },
  compute: ({ netIncome, preferred, shares: base, options, price, convertibles }) => {
    check(
      !options.length || price !== null,
      'Enter the average market price to count stock options.',
      'price',
    );
    const earnings = netIncome - preferred;
    const basic = earnings / base;
    let fromOptions = 0;
    let fromConvertibles = 0;
    let added = 0;
    let skippedOptions = 0;
    let skippedConvertibles = 0;
    if (earnings > 0) {
      for (const o of options) {
        if (price !== null && o.strike < price) fromOptions += o.count * (1 - o.strike / price);
        else skippedOptions++;
      }
      const ranked = convertibles.slice().sort((a, b) => a.addBack / a.count - b.addBack / b.count);
      for (const c of ranked) {
        const now = (earnings + added) / (base + fromOptions + fromConvertibles);
        if (c.addBack / c.count < now) {
          fromConvertibles += c.count;
          added += c.addBack;
        } else skippedConvertibles++;
      }
    }
    const dilutedShares = base + fromOptions + fromConvertibles;
    const dilutedEarnings = earnings + added;
    const diluted = dilutedEarnings / dilutedShares;
    const skipped = [
      skippedOptions ? plural(skippedOptions, 'option grant') : '',
      skippedConvertibles ? plural(skippedConvertibles, 'convertible') : '',
    ].filter(Boolean);
    return {
      basic,
      diluted,
      dilution: basic > 0 ? (1 - diluted / basic) * 100 : null,
      earnings,
      fromOptions,
      fromConvertibles,
      dilutedShares,
      dilutedEarnings,
      note:
        earnings <= 0 && options.length + convertibles.length > 0
          ? 'All options and convertibles, because there are no positive earnings to dilute.'
          : skipped.length
            ? `${skipped.join(' and ')} would not lower EPS.`
            : null,
    };
  },
  examples: [
    {
      title: 'Options and a convertible bond',
      inputs: {
        netIncome: 5000000,
        preferred: 400000,
        shares: 2000000,
        price: 40,
        options: [
          { count: 200000, strike: 25 },
          { count: 100000, strike: 50 },
        ],
        convertibles: [{ count: 150000, addBack: 180000 }],
      },
      outputs: {
        basic: 2.3,
        diluted: 2.14831461,
        dilution: 6.5950171,
        earnings: 4600000,
        fromOptions: 75000,
        fromConvertibles: 150000,
        dilutedShares: 2225000,
        dilutedEarnings: 4780000,
        note: '1 option grant would not lower EPS.',
      },
    },
    {
      title: 'Options only',
      inputs: {
        netIncome: 900000,
        shares: 400000,
        price: 30,
        options: [{ count: 60000, strike: 20 }],
      },
      outputs: { basic: 2.25, diluted: 2.14285714, fromOptions: 20000, note: null },
    },
    {
      title: 'Large company (OpenTuition)',
      inputs: {
        netIncome: 500000000,
        shares: 1000000000,
        price: 4,
        options: [{ count: 100000000, strike: 2.5 }],
        convertibles: [{ count: 12500000, addBack: 400000 }],
      },
      outputs: { basic: 0.5, diluted: 0.47657143, dilutedShares: 1050000000 },
    },
    {
      title: 'Preferred dividends (OpenStax)',
      inputs: { netIncome: 50000, preferred: 10000, shares: 5000 },
      outputs: { basic: 8, diluted: 8, earnings: 40000, dilution: 0 },
    },
    {
      title: 'Ranking several convertibles',
      inputs: {
        netIncome: 1000000,
        shares: 500000,
        convertibles: [
          { count: 100000, addBack: 300000 },
          { count: 100000, addBack: 100000 },
          { count: 100000, addBack: 190000 },
        ],
      },
      outputs: {
        basic: 2,
        diluted: 1.83333333,
        dilutedShares: 600000,
        note: '2 convertibles would not lower EPS.',
      },
    },
    {
      title: 'A loss',
      inputs: {
        netIncome: -200000,
        shares: 100000,
        price: 10,
        options: [{ count: 10000, strike: 5 }],
      },
      outputs: { basic: -2, diluted: -2, dilution: null, dilutedShares: 100000 },
    },
  ],
  refusals: [
    {
      inputs: { netIncome: 1000, shares: 100, options: [{ count: 10, strike: 5 }] },
      message: 'average market price',
    },
  ],
});

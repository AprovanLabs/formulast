import { check, defineFormula, f } from 'formulast';
import { ESTIMATE, need, percent } from '../_shared/valuation-risk';

const asset = { kind: 'asset' };
const currency = { kind: 'currency' };
const fx = (label: string, help?: string) => ({
  kind: { currency: help ? { label, help } : { label } },
});

type Method = 'continuous' | 'annual' | 'simple';

/** Growth of one unit at rate `r` over `t` years. */
function grow(method: Method, r: number, t: number) {
  if (method === 'continuous') return Math.exp(r * t);
  if (method === 'annual') return (1 + r) ** t;
  return 1 + r * t;
}

export default defineFormula({
  title: 'Forward price',
  summary:
    'Prices a forward contract from the cost of carrying an asset or from the interest rates of two currencies.',
  about:
    'The fair forward price is what it costs to buy the asset today with borrowed money and hold it to delivery. Financing and storage raise it; dividends, coupons, and other income lower it. For currencies, covered interest parity does the same job, so the currency with the higher interest rate trades at a forward discount. Quote the spot rate as units of quote currency per unit of base currency, such as 1.10 dollars per euro. By default assets use continuous compounding over 365 days and currencies use simple interest over 360 days. The result is a no-arbitrage price and not a forecast. Borrowing limits, convenience yield, and credit spreads can move market prices away from it.',
  tags: [
    'cost of carry',
    'fair value futures',
    'fx forward',
    'forward exchange rate',
    'interest rate parity',
    'covered interest parity',
    'forward points',
    'derivatives',
    'futures',
    'what should futures trade at',
  ],
  equation:
    'G(x) = e^(xT) continuous, (1 + x)^T annual, 1 + xT simple\nasset: F = (S − I + U) × G(r) × G(u) ÷ G(q)\nI, U = present value of known income and storage; q, u = income and storage yields\ncurrency: F = S × G(r quote) ÷ G(r base)\nvalue of a long contract struck at K = (F − K) ÷ G(r)',
  sources: [
    { title: 'John C. Hull, Options, Futures, and Other Derivatives (forward and futures prices)' },
    {
      title: 'CFA Institute, Pricing and Valuation of Forward Commitments',
      url: 'https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/pricing-and-valuation-of-forward-commitments',
    },
    {
      title: 'CFA Institute, Currency Exchange Rates: Understanding Equilibrium Value',
      url: 'https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/currency-exchange-rates-understanding-equilibrium-value',
    },
  ],
  caution: ESTIMATE,
  inputs: {
    kind: f.choice({
      label: 'Underlying',
      default: 'asset',
      options: { asset: 'Stock, index, bond, or commodity', currency: 'Currency pair' },
    }),
    spot: f.optional(f.number({ label: 'Spot price', min: 1e-6, max: 1e10, when: asset })),
    spotRate: f.optional(
      f.number({
        label: 'Spot exchange rate',
        min: 1e-6,
        max: 1e10,
        when: currency,
        help: 'Quote currency per unit of base currency. For EUR/USD, dollars per euro.',
      }),
    ),
    days: f.number({ label: 'Time to delivery', unit: 'days', min: 1, max: 10950 }),
    rate: f.percent({
      label: 'Risk-free interest rate',
      min: -5,
      max: 100,
      step: 0.25,
      help: 'Annual rate for the life of the contract.',
      follows: fx(
        'Interest rate, quote currency',
        'Annual rate of the second currency in the pair.',
      ),
    }),
    baseRate: f.optional(
      f.percent({
        label: 'Interest rate, base currency',
        min: -5,
        max: 100,
        step: 0.25,
        when: currency,
        help: 'Annual rate of the first currency in the pair.',
      }),
    ),
    income: f.percent({
      label: 'Income yield',
      min: 0,
      max: 50,
      default: 0,
      when: asset,
      help: 'Annual dividend or other yield. Add any convenience yield here.',
    }),
    cashIncome: f.number({
      label: 'Present value of known income',
      min: 0,
      max: 1e10,
      default: 0,
      when: asset,
      help: 'Today’s value of fixed dividends or coupons due before delivery, per unit.',
    }),
    storage: f.percent({
      label: 'Storage cost as a yield',
      min: 0,
      max: 50,
      default: 0,
      advanced: true,
      when: asset,
      help: 'Annual cost of holding the asset as a share of its price.',
    }),
    cashStorage: f.number({
      label: 'Present value of known storage costs',
      min: 0,
      max: 1e10,
      default: 0,
      advanced: true,
      when: asset,
    }),
    pip: f.number({
      label: 'Size of one forward point',
      min: 1e-8,
      max: 1000,
      default: 0.0001,
      advanced: true,
      when: currency,
      help: 'Usually 0.0001, or 0.01 for pairs quoted in yen.',
    }),
    compounding: f.choice({
      label: 'Compounding',
      default: 'usual',
      advanced: true,
      options: {
        usual: 'Usual for this market',
        continuous: 'Continuous',
        annual: 'Annual',
        simple: 'Simple interest',
      },
      help: 'Usual means continuous for assets and simple interest for currencies.',
    }),
    dayCount: f.choice({
      label: 'Days in a year',
      default: 'usual',
      advanced: true,
      options: { usual: 'Usual for this market', d365: '365', d360: '360' },
      help: 'Usual means 365 for assets and 360 for currencies.',
    }),
    quoted: f.optional(
      f.number({
        label: 'Quoted or agreed forward price',
        min: 1e-6,
        max: 1e10,
        help: 'Optional. A market quote, or the delivery price of a contract you hold.',
      }),
    ),
  },
  outputs: {
    forward: f.number({ label: 'Fair forward price', follows: fx('Fair forward rate') }),
    carry: f.number({ label: 'Forward minus spot' }),
    points: f.optional(f.number({ label: 'Forward points', decimals: 1 })),
    premium: percent('Forward premium or discount', 3),
    basis: f.text({ label: 'Convention used' }),
    gap: f.optional(f.number({ label: 'Quoted minus fair price' })),
    contractValue: f.optional(
      f.number({
        label: 'Value today of a long contract at that price',
        help: 'Per unit of the underlying. A short position has the opposite sign.',
      }),
    ),
  },
  compute: (i) => {
    const isFx = i.kind === 'currency';
    const method: Method =
      i.compounding === 'usual' ? (isFx ? 'simple' : 'continuous') : i.compounding;
    const year = i.dayCount === 'usual' ? (isFx ? 360 : 365) : i.dayCount === 'd360' ? 360 : 365;
    const t = i.days / year;
    const q =
      (isFx ? need(i.baseRate, 'baseRate', 'the interest rate of the base currency') : i.income) /
      100;
    const r = i.rate / 100;
    check(
      method !== 'simple' || (1 + r * t > 0 && 1 + q * t > 0),
      'Simple interest at a negative rate wipes out the principal over this term. Choose another compounding method.',
      'compounding',
    );
    const spot = isFx
      ? need(i.spotRate, 'spotRate', 'the spot exchange rate')
      : need(i.spot, 'spot', 'the spot price');
    const held = spot - i.cashIncome + i.cashStorage;
    check(held > 0, 'Known income must be worth less than the spot price.', 'cashIncome');
    const finance = grow(method, r, t);
    const forward = (held * finance * grow(method, i.storage / 100, t)) / grow(method, q, t);
    const carry = forward - spot;
    const names = {
      continuous: 'Continuous compounding',
      annual: 'Annual compounding',
      simple: 'Simple interest',
    };
    return {
      forward,
      carry,
      points: isFx ? carry / i.pip : null,
      premium: (carry / spot) * 100,
      basis: `${names[method]}, ${year}-day year`,
      gap: i.quoted === null ? null : i.quoted - forward,
      contractValue: i.quoted === null ? null : (forward - i.quoted) / finance,
    };
  },
  examples: [
    {
      title: 'Six-month stock index forward',
      inputs: { spot: 5000, days: 180, rate: 4.5, income: 1.5 },
      outputs: {
        forward: 5074.522506,
        carry: 74.52250584,
        premium: 1.490450117,
        points: null,
      },
    },
    {
      title: 'Valuing a contract already held',
      inputs: { spot: 5000, days: 180, rate: 4.5, income: 1.5, quoted: 5090 },
      outputs: { gap: 15.47749416, contractValue: -15.13780411 },
    },
    {
      title: 'Stock that pays no dividend',
      inputs: { spot: 40, days: 365, rate: 5 },
      outputs: { forward: 42.05084386, premium: 5.127109638 },
    },
    {
      title: 'Stock with known dividends',
      inputs: { spot: 40, days: 365, rate: 5, cashIncome: 1.5 },
      outputs: { forward: 40.47393721, carry: 0.4739372105, premium: 1.184843026 },
    },
    {
      title: 'Commodity with storage costs',
      inputs: { spot: 450, days: 365, rate: 7, cashStorage: 2 },
      outputs: { forward: 484.7736979, carry: 34.77369793 },
    },
    {
      title: 'Annual compounding with yields',
      inputs: { spot: 80, days: 365, rate: 5, income: 3, storage: 2, compounding: 'annual' },
      outputs: { forward: 83.18446602, premium: 3.980582524 },
    },
    {
      title: 'Six-month EUR/USD forward',
      inputs: { kind: 'currency', spotRate: 1.1, days: 180, rate: 4.5, baseRate: 2.5 },
      outputs: {
        forward: 1.110864198,
        carry: 0.01086419753,
        points: 108.6419753,
        premium: 0.987654321,
      },
    },
    {
      title: 'USD/JPY at a forward discount',
      inputs: { kind: 'currency', spotRate: 150, days: 90, rate: 0.5, baseRate: 4.5, pip: 0.01 },
      outputs: { forward: 148.5166873, points: -148.3312732, premium: -0.9888751545 },
    },
  ],
  refusals: [
    { inputs: { kind: 'currency', spotRate: 1.1, days: 90, rate: 4 }, message: 'base currency' },
    { inputs: { spot: 40, days: 365, rate: 5, cashIncome: 45 }, message: 'less than the spot' },
    {
      inputs: { spot: 40, days: 9000, rate: -5, compounding: 'simple' },
      message: 'Simple interest',
    },
  ],
});

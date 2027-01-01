import { defineFormula, f } from 'formulast';
import { ADVICE, money, num, pct } from '../_shared/fields';

const PAYS = { monthly: 12, quarterly: 4, semiannually: 2, annually: 1 };

export default defineFormula({
  title: 'Dividend yield',
  summary: 'Calculates dividend yield and projects income when dividends are reinvested.',
  about:
    'Dividend yield is a year of dividends divided by the share price. Yield on cost compares the same dividends with what you originally paid. The projection pays dividends on schedule, taxes them, and either reinvests the rest in new shares or keeps it as cash. The share price grows smoothly and the dividend per share steps up once a year. Companies can cut dividends, and an unusually high yield often signals that risk.',
  tags: [
    'dividend',
    'drip',
    'dividend reinvestment',
    'yield on cost',
    'passive income',
    'dividend income',
    'stocks',
    'how much dividend income',
  ],
  equation:
    'yield = annual dividend per share ÷ price\nyield on cost = annual dividend per share ÷ cost per share\nshares bought = dividend × (1 − tax) ÷ price',
  caution: ADVICE,
  inputs: {
    price: f.money({ label: 'Share price', min: 0.01, max: 1e7 }),
    dividend: f.money({ label: 'Annual dividend per share', min: 0, max: 1e6 }),
    shares: f.number({ label: 'Shares owned', min: 0.01, max: 1e10 }),
    cost: f.optional(f.money({ label: 'Your cost per share', min: 0.01, max: 1e7 })),
    years: f.integer({ label: 'Projection', unit: 'years', min: 1, max: 60, default: 10 }),
    reinvest: f.boolean({ label: 'Reinvest dividends', default: true }),
    dividendGrowth: f.percent({ label: 'Dividend growth per year', min: -20, max: 30, default: 5 }),
    priceGrowth: f.percent({ label: 'Price growth per year', min: -20, max: 30, default: 5 }),
    frequency: f.choice({
      label: 'Paid',
      default: 'quarterly',
      advanced: true,
      options: {
        monthly: 'Monthly',
        quarterly: 'Quarterly',
        semiannually: 'Twice a year',
        annually: 'Yearly',
      },
    }),
    tax: f.percent({ label: 'Tax on dividends', min: 0, max: 90, default: 0, advanced: true }),
  },
  outputs: {
    yield: pct('Dividend yield'),
    onCost: f.optional(pct('Yield on cost')),
    income: money('Annual income now, before tax'),
    payment: f.money({
      label: 'Each quarterly payment, before tax',
      follows: {
        frequency: {
          monthly: { label: 'Each monthly payment, before tax' },
          semiannually: { label: 'Each half-yearly payment, before tax' },
          annually: { label: 'Each yearly payment, before tax' },
        },
      },
    }),
    endValue: f.money({
      label: 'Projected value with reinvestment',
      follows: { reinvest: { false: { label: 'Projected value including cash' } } },
    }),
    endIncome: money('Final-year income after tax'),
    collected: f.money({
      label: 'Total dividends reinvested',
      follows: { reinvest: { false: { label: 'Total dividends taken as cash' } } },
    }),
    endShares: num('Shares at the end', 2),
    projection: f.table({
      label: 'Yearly projection',
      columns: {
        year: f.integer({ label: 'Year' }),
        received: money('Income'),
        value: money('Value'),
        held: num('Shares', 2),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'projection',
    x: 'year',
    y: ['received'],
    title: 'Dividend income each year',
  },
  compute: (i) => {
    const k = PAYS[i.frequency];
    const keep = 1 - i.tax / 100;
    let held = i.shares;
    let cash = 0;
    let collected = 0;
    let dps = i.dividend;
    const projection = [];
    for (let y = 1; y <= i.years; y++) {
      let received = 0;
      for (let j = 1; j <= k; j++) {
        const p = i.price * (1 + i.priceGrowth / 100) ** (y - 1 + j / k);
        const d = ((held * dps) / k) * keep;
        received += d;
        if (i.reinvest) held += d / p;
        else cash += d;
      }
      collected += received;
      projection.push({
        year: y,
        received,
        value: held * i.price * (1 + i.priceGrowth / 100) ** y + cash,
        held,
      });
      dps *= 1 + i.dividendGrowth / 100;
    }
    const last = projection[projection.length - 1];
    const income = i.shares * i.dividend;
    return {
      yield: (i.dividend / i.price) * 100,
      onCost: i.cost === null ? null : (i.dividend / i.cost) * 100,
      income,
      payment: income / k,
      endValue: last.value,
      endIncome: last.received,
      collected,
      endShares: held,
      projection,
    };
  },
  examples: [
    {
      title: 'Dividend growth stock',
      inputs: { price: 80, dividend: 2.8, shares: 250, cost: 60, years: 15 },
      outputs: {
        onCost: 4.666666667,
        income: 700,
        payment: 175,
        endValue: 69041.98674,
        endIncome: 2253.671202,
        collected: 20192.21948,
        endShares: 415.1297013,
        yield: 3.5,
      },
    },
    {
      title: 'Taken as cash',
      inputs: {
        price: 50,
        dividend: 2,
        shares: 100,
        years: 3,
        reinvest: false,
        dividendGrowth: 0,
        priceGrowth: 0,
        cost: null,
      },
      outputs: { endValue: 5600, collected: 600, endShares: 100 },
    },
    {
      title: 'Monthly payer with tax',
      inputs: {
        price: 25,
        dividend: 1.5,
        shares: 400,
        years: 5,
        dividendGrowth: 3,
        priceGrowth: 2,
        frequency: 'monthly',
        tax: 15,
        cost: null,
      },
      outputs: {
        onCost: null,
        income: 600,
        payment: 50,
        endValue: 14272.39167,
        endIncome: 721.4171061,
        collected: 3086.892732,
        endShares: 517.0777947,
        yield: 6,
      },
    },
  ],
});

import { defineFormula, f } from 'formulast';
import { amount, growth, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Real return',
  summary:
    'Converts a nominal investment return into the gain in purchasing power after fees, tax, and inflation.',
  about:
    'A return only makes you richer to the extent it outpaces rising prices. This charges fees on the balance after each year’s growth, taxes whatever gain is left each year, and then removes inflation with the Fisher relation. Simply subtracting inflation slightly overstates the result. Taxing gains every year fits interest and dividends. Gains taxed only on sale keep more.',
  tags: [
    'real return',
    'real interest rate',
    'fisher equation',
    'inflation adjusted',
    'after tax return',
    'fees',
    'investing',
    'inflation',
    'real return after inflation',
  ],
  equation:
    'after fees = (1 + nominal) × (1 − fees) − 1\nafter tax = after fees × (1 − tax rate), when positive\nreal = (1 + after tax) ÷ (1 + inflation) − 1',
  sources: [
    { title: 'Fisher, The Theory of Interest, 1930' },
    {
      title: 'SEC Investor.gov, How Fees and Expenses Affect Your Investment Portfolio',
      url: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/updated',
    },
  ],
  caution: 'An illustration with constant rates, not investment or tax advice.',
  inputs: {
    nominal: rate('Nominal annual return', { min: -50, max: 100 }),
    inflation: rate('Annual inflation', { min: -20, max: 100 }),
    fees: rate('Annual fees', { max: 10, default: 0, step: 0.05 }),
    tax: rate('Tax rate on gains', { default: 0, step: 1 }),
    invested: amount('Amount invested', { default: 10000 }),
    years: f.integer({ label: 'Years held', unit: 'years', min: 1, max: 80, default: 20 }),
  },
  outputs: {
    real: pct('Real annual return'),
    afterCosts: pct('Nominal return after fees and tax'),
    beforeCosts: pct('Real return before fees and tax'),
    endReal: money('Ending value in today’s money'),
    endNominal: money('Ending value in future money'),
    drag: money('Lost to fees and tax', 'In today’s money.'),
    path: f.table({
      label: 'Yearly values',
      columns: {
        year: f.integer({ label: 'Year' }),
        nominalValue: money('Future money'),
        realValue: money('Today’s money'),
      },
    }),
  },
  chart: { type: 'line', table: 'path', x: 'year', y: ['nominalValue', 'realValue'] },
  compute: ({ nominal, inflation, fees, tax, invested, years }) => {
    const net = (nominal - fees - (nominal * fees) / 100) / 100;
    const kept = net > 0 ? net * (1 - tax / 100) : net;
    const inf = inflation / 100;
    const real = (kept - inf) / (1 + inf);
    const path = [];
    for (let year = 0; year <= years; year++)
      path.push({
        year,
        nominalValue: invested * (1 + growth(kept, year)),
        realValue: invested * (1 + growth(real, year)),
      });
    const gross = (nominal / 100 - inf) / (1 + inf);
    const end = path[years];
    return {
      real: real * 100,
      afterCosts: kept * 100,
      beforeCosts: gross * 100,
      endReal: end.realValue,
      endNominal: end.nominalValue,
      drag: Math.max(0, invested * (1 + growth(gross, years)) - end.realValue),
      path,
    };
  },
  examples: [
    {
      title: 'Balanced portfolio',
      inputs: { nominal: 7, inflation: 3, fees: 0.5, tax: 15, invested: 50000, years: 20 },
      outputs: {
        afterCosts: 5.49525,
        real: 2.4226,
        endReal: 80701.8747,
        endNominal: 145756.5625,
        drag: 26425.6485,
      },
      tolerance: 0.001,
    },
    {
      title: 'SEC fee illustration at 1%',
      inputs: { nominal: 4, inflation: 0, tax: 0, fees: 1, invested: 100000, years: 20 },
      outputs: { endNominal: 179000 },
      tolerance: 500,
    },
    {
      title: 'SEC fee illustration at 0.5%',
      inputs: { nominal: 4, inflation: 0, tax: 0, fees: 0.5, invested: 100000, years: 20 },
      outputs: { endNominal: 198000 },
      tolerance: 500,
    },
    {
      title: 'Savings losing ground',
      inputs: { nominal: 2, inflation: 4, fees: 0, tax: 25 },
      outputs: { afterCosts: 1.5, real: -2.4038 },
      tolerance: 0.001,
    },
    {
      title: 'A loss is not taxed',
      inputs: { nominal: -10, inflation: 0, fees: 0, tax: 30 },
      outputs: { real: -10 },
    },
  ],
});

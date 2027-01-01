import { check, defineFormula, f } from 'formulast';
import { num, pct, text } from '../_shared/fields';

const price = (label: string, mode: string, help?: string) =>
  f.optional(f.number({ label, help, min: 1e-9, max: 1e12, when: { mode } }));

export default defineFormula({
  title: 'Purchasing power parity',
  summary:
    'Finds the exchange rate implied by prices in two countries and how far the market rate departs from it.',
  about:
    'Absolute purchasing power parity is the exchange rate at which the same basket costs the same in both countries, the idea behind the Big Mac index. Relative parity instead projects how a past rate should have moved given inflation in each country. Quote the market rate as units of local currency per unit of base currency. A single good or a short span is a rough guide, since wages, rents, and trade costs keep prices apart for years.',
  tags: [
    'ppp',
    'big mac index',
    'real exchange rate',
    'overvalued currency',
    'undervalued currency',
    'law of one price',
    'relative ppp',
    'is a currency overvalued',
  ],
  equation:
    'PPP rate = local price ÷ base price\nvaluation of local currency = PPP rate ÷ market rate − 1\nrelative PPP rate = past rate × (1 + local inflation) ÷ (1 + base inflation)',
  sources: [
    {
      title: 'IMF Finance & Development, Purchasing Power Parity: Weights Matter',
      url: 'https://www.imf.org/external/pubs/ft/fandd/basics/ppp.htm',
    },
    {
      title: 'The Economist, Big Mac index data',
      url: 'https://github.com/TheEconomist/big-mac-data',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Approach',
      default: 'absolute',
      options: { absolute: 'Absolute: compare prices', relative: 'Relative: compare inflation' },
    }),
    local: price('Local price', 'absolute', 'Price of the basket in the local currency.'),
    base: price(
      'Base price',
      'absolute',
      'Price of the same basket in the base currency, such as US dollars.',
    ),
    past: price(
      'Past exchange rate',
      'relative',
      'Local currency per unit of base currency at the start.',
    ),
    localInflation: f.percent({
      label: 'Local inflation since then',
      help: 'Total over the whole period.',
      min: -90,
      max: 1e6,
      default: 0,
      when: { mode: 'relative' },
    }),
    baseInflation: f.percent({
      label: 'Base country inflation since then',
      help: 'Total over the whole period.',
      min: -90,
      max: 1e6,
      default: 0,
      when: { mode: 'relative' },
    }),
    market: f.number({
      label: 'Market exchange rate',
      help: 'Local currency per unit of base currency.',
      min: 1e-9,
      max: 1e12,
    }),
  },
  outputs: {
    ppp: f.number({
      label: 'PPP exchange rate',
      help: 'Local currency per unit of base currency.',
    }),
    valuation: pct('Over- or undervaluation of local currency', 1, 'Positive means overvalued.'),
    verdict: text('Assessment'),
    converted: f.optional(num('Local price in base currency')),
    priceLevel: f.optional(num('Price level index (base = 100)', 1)),
    inverse: f.number({ label: 'PPP rate, base per local unit' }),
    change: f.optional(pct('Implied change in the exchange rate', 1)),
  },
  compute: (i) => {
    let ppp: number;
    const abs = i.mode === 'absolute';
    if (abs) {
      check(i.local !== null, 'Enter the local price.', 'local');
      check(i.base !== null, 'Enter the base price.', 'base');
      ppp = i.local / i.base;
    } else {
      check(i.past !== null, 'Enter the past exchange rate.', 'past');
      ppp = (i.past * (1 + i.localInflation / 100)) / (1 + i.baseInflation / 100);
    }
    const v = (ppp / i.market - 1) * 100;
    return {
      ppp,
      valuation: v,
      verdict:
        Math.abs(v) < 0.05
          ? 'Local currency is at parity'
          : v > 0
            ? 'Local currency is overvalued'
            : 'Local currency is undervalued',
      converted: abs ? i.local! / i.market : null,
      priceLevel: abs ? v + 100 : null,
      inverse: 1 / ppp,
      change: abs ? null : (ppp / i.past! - 1) * 100,
    };
  },
  examples: [
    {
      title: 'A burger priced in yen',
      inputs: { local: 480, base: 6, market: 150 },
      outputs: {
        ppp: 80,
        valuation: -46.6667,
        converted: 3.2,
        priceLevel: 53.3333,
        verdict: 'Local currency is undervalued',
      },
      tolerance: 0.001,
    },
    {
      title: 'An overvalued currency',
      inputs: { local: 7.2, base: 6, market: 0.8 },
      outputs: { ppp: 1.2, valuation: 50, priceLevel: 150 },
    },
    {
      title: 'Relative parity over five years',
      inputs: { mode: 'relative', past: 20, localInflation: 32, baseInflation: 10, market: 25 },
      outputs: { ppp: 24, change: 20, valuation: -4 },
    },
  ],
  refusals: [{ inputs: { market: 2, local: 5 }, message: 'base price' }],
});

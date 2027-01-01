import { check, defineFormula, f } from 'formulast';
import { num, pct, text } from '../_shared/fields';

const part = (label: string, help?: string, min = 0) =>
  f.optional(f.number({ label, help, min, max: 1e15, when: { mode: 'spending' } }));
const any = (label: string, help?: string) =>
  f.optional(f.number({ label, help, min: 1e-6, max: 1e15, when: { mode: 'convert' } }));

export default defineFormula({
  title: 'Real GDP and deflator',
  summary:
    'Adds up GDP from spending and converts between nominal GDP, real GDP, and the GDP deflator.',
  about:
    'Nominal GDP is consumption plus investment, government purchases, and exports, less imports. Real GDP restates it in base-year prices using the deflator, an index that equals 100 in the base year. Build GDP from its components, or give any two of nominal GDP, real GDP, and the deflator to get the third. Use one unit throughout, such as billions. Add last year’s figures to see real growth and inflation. Government purchases exclude transfers such as pensions.',
  tags: [
    'gdp deflator',
    'real gdp',
    'nominal gdp',
    'expenditure approach',
    'gdp growth',
    'c + i + g + nx',
    'gross domestic product',
    'how to calculate real gdp',
  ],
  equation:
    'GDP = C + I + G + (X − M)\nreal GDP = nominal GDP ÷ deflator × 100\ndeflator = nominal GDP ÷ real GDP × 100',
  sources: [
    {
      title: 'US Bureau of Economic Analysis, GDP Price Deflator',
      url: 'https://www.bea.gov/data/prices-inflation/gdp-price-deflator',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Start from',
      default: 'spending',
      options: { spending: 'Spending components', convert: 'Any two of nominal, real, deflator' },
    }),
    consumption: part('Consumption (C)'),
    investment: part(
      'Investment (I)',
      'Business investment, housing, and changes in inventories.',
      -1e15,
    ),
    government: part('Government purchases (G)'),
    exports: part('Exports (X)'),
    imports: part('Imports (M)'),
    priceLevel: f.optional(
      f.number({
        label: 'GDP deflator',
        help: '100 in the base year. Leave blank for nominal GDP only.',
        min: 1e-6,
        max: 1e9,
        when: { mode: 'spending' },
      }),
    ),
    nominal: any('Nominal GDP', 'Fill in any two of these three.'),
    real: any('Real GDP'),
    deflator: any('GDP deflator', '100 in the base year.'),
    lastNominal: f.optional(f.number({ label: 'Last year’s nominal GDP', min: 1e-6, max: 1e15 })),
    lastReal: f.optional(f.number({ label: 'Last year’s real GDP', min: 1e-6, max: 1e15 })),
  },
  outputs: {
    lead: text('Lead'),
    realGdp: f.optional(num('Real GDP')),
    nominalGdp: num('Nominal GDP'),
    gdpDeflator: f.optional(num('GDP deflator')),
    realGrowth: f.optional(pct('Real GDP growth')),
    nominalGrowth: f.optional(pct('Nominal GDP growth')),
    inflation: f.optional(pct('Inflation by the deflator')),
    netExports: f.optional(num('Net exports')),
    mix: f.table({
      label: 'Components',
      columns: { item: text('Component'), value: num('Amount'), share: pct('Share of GDP', 1) },
    }),
  },
  headline: 'lead',
  compute: (i) => {
    let nominal: number;
    let real: number | null;
    let deflator: number | null;
    let lead = 'realGdp';
    let netExports: number | null = null;
    let mix: { item: string; value: number; share: number }[] = [];
    if (i.mode === 'spending') {
      const keys = ['consumption', 'investment', 'government', 'exports', 'imports'] as const;
      for (const k of keys)
        check(i[k] !== null, 'Fill in every spending component, using 0 where there is none.', k);
      const [C, I, G, X, M] = keys.map((k) => i[k]!);
      netExports = X - M;
      nominal = C + I + G + netExports;
      check(nominal > 0, 'GDP must come out above zero. Check the components.', 'imports');
      deflator = i.priceLevel;
      real = deflator === null ? null : (nominal / deflator) * 100;
      if (deflator === null) {
        check(
          i.lastReal === null,
          'Enter the GDP deflator to compare with last year’s real GDP.',
          'priceLevel',
        );
        lead = 'nominalGdp';
      }
      mix = (
        [
          ['Consumption', C],
          ['Investment', I],
          ['Government purchases', G],
          ['Net exports', netExports],
        ] as [string, number][]
      ).map(([item, value]) => ({ item, value, share: (value / nominal) * 100 }));
    } else {
      const given = [i.nominal, i.real, i.deflator].filter((v) => v !== null).length;
      check(given === 2, 'Fill in exactly two of nominal GDP, real GDP, and the deflator.');
      if (i.real === null) {
        nominal = i.nominal!;
        deflator = i.deflator!;
        real = (nominal / deflator) * 100;
      } else if (i.nominal === null) {
        real = i.real;
        deflator = i.deflator!;
        nominal = (real * deflator) / 100;
        lead = 'nominalGdp';
      } else {
        nominal = i.nominal;
        real = i.real;
        deflator = (nominal / real) * 100;
        lead = 'gdpDeflator';
      }
    }
    const { lastNominal: n0, lastReal: r0 } = i;
    return {
      lead,
      realGdp: real,
      nominalGdp: nominal,
      gdpDeflator: deflator,
      realGrowth: r0 === null || real === null ? null : (real / r0 - 1) * 100,
      nominalGrowth: n0 === null ? null : (nominal / n0 - 1) * 100,
      inflation:
        n0 === null || r0 === null || deflator === null
          ? null
          : (deflator / ((n0 / r0) * 100) - 1) * 100,
      netExports,
      mix,
    };
  },
  examples: [
    {
      title: 'GDP from spending, in billions',
      inputs: {
        consumption: 14000,
        investment: 3600,
        government: 3500,
        exports: 2500,
        imports: 3100,
        priceLevel: 125,
        lastNominal: 19380,
        lastReal: 16150,
      },
      outputs: {
        nominalGdp: 20500,
        realGdp: 16400,
        netExports: -600,
        realGrowth: 1.548,
        nominalGrowth: 5.7792,
        inflation: 4.1667,
      },
      tolerance: 0.001,
    },
    {
      title: 'Nominal GDP only',
      inputs: { consumption: 700, investment: 150, government: 200, exports: 100, imports: 150 },
      outputs: { nominalGdp: 1000, realGdp: null, lead: 'nominalGdp' },
    },
    {
      title: 'Deflator from nominal and real GDP',
      inputs: { mode: 'convert', nominal: 2400, real: 2000 },
      outputs: { gdpDeflator: 120, lead: 'gdpDeflator', mix: [] },
    },
    {
      title: 'Nominal GDP from real GDP',
      inputs: { mode: 'convert', real: 800, deflator: 95 },
      outputs: { nominalGdp: 760, lead: 'nominalGdp' },
    },
    {
      title: 'Real GDP from the deflator',
      inputs: { mode: 'convert', nominal: 550, deflator: 110 },
      outputs: { realGdp: 500 },
    },
  ],
  refusals: [
    {
      inputs: {
        consumption: 700,
        investment: 150,
        government: 200,
        exports: 100,
        imports: 150,
        lastReal: 900,
      },
      message: 'GDP deflator',
    },
    { inputs: { mode: 'convert', nominal: 100 }, message: 'exactly two' },
  ],
});

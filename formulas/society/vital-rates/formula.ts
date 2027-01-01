import { check, defineFormula, f } from 'formulast';
import { num, PRESTON } from '../_shared/fields';

const count = (label: string, help?: string) => f.number({ label, help, min: 0, max: 1e10 });
const opt = (label: string, help?: string) => f.optional(count(label, help));
const per = (label: string, unit = 'per 1,000', help?: string) =>
  f.number({ label, unit, help, decimals: 2 });

export default defineFormula({
  title: 'Vital rates',
  summary:
    'Converts births, deaths, and migration into crude rates, natural increase, and fertility and infant mortality rates.',
  about:
    'Vital rates express demographic events per 1,000 people per year so that places of different sizes can be compared. Use the mid-year population. Crude rates ignore age structure, so an older population can show a higher death rate than a younger one even when it is healthier at every age. The general fertility rate relates births to women of childbearing age, usually 15 to 49 or 15 to 44. Infant mortality counts deaths under age one per 1,000 live births. If your counts cover several years, set the period length and the rates are annualized.',
  tags: [
    'crude birth rate',
    'crude death rate',
    'natural increase',
    'general fertility rate',
    'infant mortality rate',
    'how to calculate birth rate',
    'population growth rate',
    'doubling time',
    'net migration rate',
    'demography',
  ],
  equation:
    'CBR = births ÷ population × 1,000\nCDR = deaths ÷ population × 1,000\nRNI = CBR − CDR\nGFR = births ÷ women of childbearing age × 1,000\nIMR = infant deaths ÷ births × 1,000\ngrowth = RNI + net migration ÷ population × 1,000',
  sources: [
    PRESTON,
    {
      title:
        'United Nations, Principles and Recommendations for a Vital Statistics System, Revision 3 (2014)',
      url: 'https://unstats.un.org/unsd/demographic/standmeth/principles/M19Rev3en.pdf',
    },
  ],
  inputs: {
    population: f.number({ label: 'Mid-year population', min: 1, max: 1e11 }),
    births: count('Live births'),
    deaths: count('Deaths'),
    women: f.optional(f.number({ label: 'Women of childbearing age', min: 1, max: 1e11 })),
    infantDeaths: opt('Deaths under age one'),
    migration: f.optional(
      f.number({
        label: 'Net migration',
        help: 'Arrivals minus departures. Negative for net outflow.',
        min: -1e10,
        max: 1e10,
      }),
    ),
    years: f.number({
      label: 'Years covered by the counts',
      unit: 'years',
      min: 0.1,
      max: 100,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    increase: per('Rate of natural increase'),
    cbr: per('Crude birth rate'),
    cdr: per('Crude death rate'),
    gfr: f.optional(per('General fertility rate')),
    imr: f.optional(per('Infant mortality rate', 'per 1,000 births')),
    nmr: f.optional(per('Net migration rate')),
    growth: per('Growth rate'),
    doubling: f.optional(
      f.number({ label: 'Doubling time at this rate', unit: 'years', decimals: 1 }),
    ),
    vitalIndex: f.optional(num('Births per 100 deaths', 1)),
    change: num('Change in population per year', 0),
  },
  compute: (i) => {
    check(
      i.women === null || i.women <= i.population,
      'Women of childbearing age can’t exceed the population.',
      'women',
    );
    check(
      i.infantDeaths === null || i.infantDeaths <= i.deaths,
      'Infant deaths are part of total deaths and can’t exceed them.',
      'infantDeaths',
    );
    const y = i.years;
    const r = (x: number, base = i.population) => (x / y / base) * 1000;
    const cbr = r(i.births);
    const cdr = r(i.deaths);
    const nmr = i.migration === null ? null : r(i.migration);
    const growth = cbr - cdr + (nmr ?? 0);
    return {
      increase: cbr - cdr,
      cbr,
      cdr,
      gfr: i.women === null ? null : r(i.births, i.women),
      imr: i.infantDeaths === null || i.births === 0 ? null : (i.infantDeaths / i.births) * 1000,
      nmr,
      growth,
      doubling: growth > 0 ? Math.LN2 / Math.log1p(growth / 1000) : null,
      vitalIndex: i.deaths > 0 ? (i.births / i.deaths) * 100 : null,
      change: (i.births - i.deaths + (i.migration ?? 0)) / y,
    };
  },
  examples: [
    {
      title: 'A region of 2.5 million',
      inputs: {
        population: 2500000,
        births: 30000,
        deaths: 21000,
        women: 600000,
        infantDeaths: 150,
        migration: 6000,
      },
      outputs: {
        cbr: 12,
        cdr: 8.4,
        increase: 3.6,
        gfr: 50,
        imr: 5,
        nmr: 2.4,
        growth: 6,
        change: 15000,
        vitalIndex: 142.857,
      },
      tolerance: 0.001,
    },
    {
      title: 'Growth of 2% a year',
      inputs: { population: 100000, births: 2800, deaths: 800 },
      outputs: { increase: 20, doubling: 35.0028, gfr: null },
      tolerance: 0.001,
    },
    {
      title: 'Natural decrease',
      inputs: { population: 500000, births: 4000, deaths: 6000, migration: -500 },
      outputs: { increase: -4, growth: -5, doubling: null, change: -2500 },
    },
    {
      title: 'Five years of counts',
      inputs: { population: 20000, births: 1200, deaths: 900, years: 5 },
      outputs: { cbr: 12, cdr: 9, increase: 3, change: 60 },
    },
  ],
});

import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Solar panel output',
  summary: 'Estimates daily, yearly, and lifetime output of a solar array from peak sun hours.',
  about:
    'Peak sun hours express a day of sunlight as hours at full strength (1,000 W/m²). Yearly averages run from about 2.5 to 3 in northern Europe to 5 or 6 in sunny deserts; use the figure for your panel tilt if you have it. System losses, inverter efficiency, and aging default to values from the PVWatts model. PVWatts adds heat and reflection losses on top of those, so this estimate takes off a further 7% by default. That is a rough middle value, close to the gap in the published PVWatts example; raise it for hot climates. Winter days produce far less than this average.',
  tags: [
    'solar panels',
    'solar output',
    'photovoltaic',
    'pv',
    'peak sun hours',
    'solar production',
    'kwh',
    'renewable energy',
    'how much power will solar make',
  ],
  equation:
    'kW = panels × watts ÷ 1000\ndaily kWh = kW × sun hours × (1 − losses) × inverter × (1 − heat and reflection)\nyear n = first year × (1 − degradation)^(n − 1)',
  sources: [
    {
      title: 'Dobos, PVWatts Version 5 Manual, NREL/TP-6A20-62641 (2014)',
      url: 'https://docs.nlr.gov/docs/fy14osti/62641.pdf',
    },
    {
      title: 'PVWatts V6 API documentation, example response',
      url: 'https://developer.nlr.gov/docs/solar/pvwatts/v6/',
    },
  ],
  inputs: {
    panels: f.integer({ label: 'Number of panels', min: 1, max: 1000000 }),
    watts: f.number({ label: 'Rating per panel', unit: 'W', min: 1, max: 2000, default: 400 }),
    sun: f.number({
      label: 'Peak sun hours per day',
      unit: 'h',
      min: 0.1,
      max: 12,
      step: 0.1,
      help: 'Equal to daily irradiation in kWh/m².',
    }),
    rate: f.optional(
      f.money({
        label: 'Value per kWh',
        min: 0,
        max: 100,
        step: 0.01,
        help: 'Optional. Your electricity price or export rate.',
      }),
    ),
    losses: f.percent({
      label: 'System losses',
      min: 0,
      max: 90,
      default: 14,
      advanced: true,
      help: 'Dirt, shading, wiring, and mismatch.',
    }),
    inverter: f.percent({
      label: 'Inverter efficiency',
      min: 50,
      max: 100,
      default: 96,
      advanced: true,
    }),
    moduleLoss: f.percent({
      label: 'Heat and reflection loss',
      min: 0,
      max: 50,
      default: 7,
      help: 'Output lost to warm panels and light hitting the glass at an angle. Use more in hot climates.',
    }),
    degradation: f.percent({
      label: 'Yearly degradation',
      min: 0,
      max: 10,
      step: 0.1,
      default: 0.5,
      advanced: true,
    }),
    years: f.integer({
      label: 'System life',
      unit: 'years',
      min: 1,
      max: 50,
      default: 25,
      advanced: true,
    }),
  },
  outputs: {
    yearly: f.number({ label: 'First-year output', unit: 'kWh', decimals: 0 }),
    daily: f.number({ label: 'Average per day', unit: 'kWh', decimals: 1 }),
    monthly: f.number({ label: 'Average per month', unit: 'kWh', decimals: 0 }),
    size: f.number({ label: 'System size', unit: 'kW', decimals: 2 }),
    specific: f.number({ label: 'Yield per kW per year', unit: 'kWh/kW', decimals: 0 }),
    lifetime: f.number({ label: 'Lifetime output', unit: 'kWh', decimals: 0 }),
    savings: f.optional(f.money({ label: 'First-year value' })),
    lifetimeSavings: f.optional(f.money({ label: 'Lifetime value' })),
    byYear: f.table({
      label: 'Yearly output',
      columns: {
        year: f.integer({ label: 'Year' }),
        kwh: f.number({ label: 'Output', unit: 'kWh', decimals: 0 }),
      },
    }),
  },
  chart: {
    scale: 'fit',
    type: 'line',
    table: 'byYear',
    x: 'year',
    y: ['kwh'],
    title: 'Yearly output as panels age',
  },
  compute: (i) => {
    const size = (i.panels * i.watts) / 1000;
    const ratio = (1 - i.losses / 100) * (i.inverter / 100) * (1 - i.moduleLoss / 100);
    const daily = size * i.sun * ratio;
    const yearly = daily * 365;
    let lifetime = 0;
    const byYear = [];
    for (let year = 1; year <= i.years; year++) {
      const kwh = yearly * (1 - i.degradation / 100) ** (year - 1);
      lifetime += kwh;
      byYear.push({ year, kwh });
    }
    return {
      yearly,
      daily,
      monthly: yearly / 12,
      size,
      specific: yearly / size,
      lifetime,
      savings: i.rate === null ? null : yearly * i.rate,
      lifetimeSavings: i.rate === null ? null : lifetime * i.rate,
      byYear,
    };
  },
  examples: [
    {
      title: '6 kW home system',
      inputs: { panels: 15, sun: 4.5, rate: 0.2 },
      outputs: {
        size: 6,
        daily: 20.730816,
        yearly: 7566.74784,
        savings: 1513.34957,
        lifetime: 178241.944,
      },
    },
    {
      title: 'Hot climate, three years',
      inputs: {
        panels: 10,
        watts: 500,
        sun: 6,
        moduleLoss: 8,
        degradation: 1,
        years: 3,
      },
      outputs: { daily: 22.78656, byYear: [{}, {}, { kwh: 8151.58422 }] },
    },
    {
      title: 'One panel, no losses',
      inputs: { panels: 1, watts: 100, sun: 5, losses: 0, moduleLoss: 0, inverter: 100, years: 1 },
      outputs: { daily: 0.5, yearly: 182.5, lifetime: 182.5 },
    },
    {
      title: 'PVWatts example near Boulder',
      inputs: { panels: 10, sun: 5.618, losses: 10 },
      // Published PVWatts result, matched within about 2%.
      outputs: { yearly: 6575 },
      tolerance: 130,
    },
  ],
});

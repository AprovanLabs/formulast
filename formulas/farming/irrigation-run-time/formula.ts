import { defineFormula, f } from 'formulast';
import { IN3_PER_GAL, measure, need, result, SQFT_PER_ACRE, units } from '../_shared/common';

export default defineFormula({
  title: 'Irrigation run time',
  summary:
    'Finds the application rate of a sprinkler or drip system and how long to run it for a target depth.',
  about:
    'Spreads the flow of one sprinkler or emitter over the ground it serves. For sprinklers, use the spacing along the line and between lines. For drip, use the emitter spacing and the width each line waters, which is the bed or row width divided by the number of lines in it. Efficiency raises the gross depth to make up for evaporation, wind drift, and uneven coverage; sprinklers often reach 70 to 85% and drip 85 to 95%. Splitting the water into several runs helps when soil takes it up slowly.',
  tags: [
    'irrigation',
    'drip irrigation',
    'sprinkler',
    'precipitation rate',
    'how long to run irrigation',
    'application rate',
    'water',
  ],
  equation:
    'sprinkler in/h = 96.25 × gal/min ÷ area (ft²)\ndrip in/h = 231 × gal/h ÷ area (in²)\nmm/h = L/h ÷ area (m²)\nrun time = depth ÷ efficiency ÷ rate',
  sources: [
    {
      title: 'University of Arkansas FSA6174: Drip Irrigation Fundamentals',
      url: 'https://uaex.uada.edu/publications/pdf/FSA6174.pdf',
    },
    {
      title:
        'University of California Cooperative Extension: Landscape Irrigation System Evaluation and Management',
      url: 'https://ucanr.edu/sites/default/files/2013-02/160836.pdf',
    },
  ],
  inputs: {
    system: f.choice({
      label: 'System',
      default: 'sprinkler',
      options: { sprinkler: 'Sprinkler', drip: 'Drip' },
    }),
    units: units(),
    depth: measure('in', 'mm', { label: 'Water the crop needs', min: 0.01, max: 500, step: 0.1 }),
    sprinklerFlow: f.optional(
      measure('gal/min', 'L/min', {
        label: 'Flow per sprinkler',
        min: 0.05,
        max: 2000,
        when: { system: 'sprinkler' },
      }),
    ),
    headSpacing: f.optional(
      measure('ft', 'm', {
        label: 'Spacing between sprinklers',
        min: 1,
        max: 500,
        when: { system: 'sprinkler' },
      }),
    ),
    lineSpacing: f.optional(
      measure('ft', 'm', {
        label: 'Spacing between lines',
        min: 1,
        max: 500,
        when: { system: 'sprinkler' },
      }),
    ),
    emitterFlow: f.optional(
      measure('gal/h', 'L/h', {
        label: 'Flow per emitter',
        min: 0.02,
        max: 100,
        when: { system: 'drip' },
      }),
    ),
    emitterSpacing: f.optional(
      measure('in', 'cm', {
        label: 'Spacing between emitters',
        min: 2,
        max: 1000,
        when: { system: 'drip' },
      }),
    ),
    width: f.optional(
      measure('in', 'cm', {
        label: 'Width watered by each line',
        min: 2,
        max: 1000,
        when: { system: 'drip' },
        help: 'Bed or row width divided by the number of drip lines in it.',
      }),
    ),
    efficiency: f.percent({
      label: 'Application efficiency',
      min: 20,
      max: 100,
      default: 100,
      help: 'Leave at 100% to treat the depth as the gross amount applied.',
    }),
    runs: f.integer({
      label: 'Number of runs',
      min: 1,
      max: 100,
      default: 1,
      advanced: true,
      help: 'Splits the total time into shorter sessions.',
    }),
    area: f.optional(
      measure('acres', 'ha', {
        label: 'Irrigated area',
        min: 0.01,
        max: 1e5,
        help: 'Optional. Gives the total water used.',
      }),
    ),
  },
  outputs: {
    hours: f.number({ label: 'Run time', unit: 'h', decimals: 2 }),
    minutes: f.number({ label: 'Run time in minutes', unit: 'min', decimals: 0 }),
    perRun: f.number({ label: 'Length of each run', unit: 'min', decimals: 0 }),
    rate: result('Application rate', 'in/h', 'mm/h', 2),
    gross: result('Gross depth applied', 'in', 'mm', 2),
    volume: f.optional(result('Total water', 'gal', 'L', 0)),
  },
  compute: (i) => {
    const us = i.units === 'us';
    let rate: number;
    if (i.system === 'sprinkler') {
      const q = need(i.sprinklerFlow, 'the flow per sprinkler', 'sprinklerFlow') * 60;
      const a =
        need(i.headSpacing, 'the sprinkler spacing', 'headSpacing') *
        need(i.lineSpacing, 'the line spacing', 'lineSpacing');
      rate = us ? (q * IN3_PER_GAL) / (a * 144) : q / a;
    } else {
      const q = need(i.emitterFlow, 'the flow per emitter', 'emitterFlow');
      const a =
        need(i.emitterSpacing, 'the emitter spacing', 'emitterSpacing') *
        need(i.width, 'the width each line waters', 'width');
      rate = us ? (q * IN3_PER_GAL) / a : q / (a / 10000);
    }
    const gross = i.depth / (i.efficiency / 100);
    const hours = gross / rate;
    const perArea = us ? (SQFT_PER_ACRE * 144) / IN3_PER_GAL : 10000;
    return {
      hours,
      minutes: hours * 60,
      perRun: (hours * 60) / i.runs,
      rate,
      gross,
      volume: i.area === null ? null : gross * i.area * perArea,
    };
  },
  examples: [
    {
      title: 'Solid-set sprinklers',
      inputs: {
        depth: 1,
        sprinklerFlow: 5,
        headSpacing: 40,
        lineSpacing: 60,
        efficiency: 75,
        area: 10,
      },
      outputs: {
        hours: 6.649350649,
        minutes: 398.961039,
        rate: 0.2005208333,
        gross: 1.333333333,
        perRun: 398.961039,
        volume: 362057.1429,
      },
    },
    {
      title: 'Drip tape on 24 inch beds',
      inputs: {
        system: 'drip',
        depth: 1,
        emitterFlow: 0.3,
        emitterSpacing: 12,
        width: 24,
        runs: 6,
      },
      outputs: {
        hours: 4.155844156,
        minutes: 249.3506494,
        rate: 0.240625,
        gross: 1,
        perRun: 41.55844156,
      },
    },
    {
      title: 'Metric sprinklers',
      inputs: {
        units: 'metric',
        depth: 25,
        sprinklerFlow: 20,
        headSpacing: 12,
        lineSpacing: 12,
        efficiency: 80,
        area: 2,
      },
      outputs: {
        hours: 3.75,
        minutes: 225,
        rate: 8.333333333,
        gross: 31.25,
        perRun: 225,
        volume: 625000,
      },
    },
    {
      title: 'Metric drip line',
      inputs: {
        system: 'drip',
        units: 'metric',
        depth: 6,
        emitterFlow: 1.6,
        emitterSpacing: 30,
        width: 100,
      },
      outputs: { hours: 1.125, minutes: 67.5, rate: 5.333333333, gross: 6, perRun: 67.5 },
    },
  ],
  refusals: [{ inputs: { system: 'drip', depth: 1 }, message: 'emitter' }],
});

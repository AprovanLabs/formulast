import { defineFormula, f, sum } from 'formulast';
import { KG_PER_LB, length, MM_PER_IN, unitsInput } from '../_shared/press';

const mass = (label: string) =>
  f.number({ label, unit: 'lb', follows: { units: { metric: { unit: 'kg' } } } });

export default defineFormula({
  title: 'Ink usage',
  summary:
    'Estimates the printing ink a job needs from the coverage of each color, the sheet size, and the run.',
  about:
    'Ink use grows in step with the area printed and the share of it each color covers. Take coverage per separation from your prepress software; text alone is often 5–10% and a photograph 20–40% per process color. Laydown is the weight of ink in a solid square meter. Offset on coated paper transfers about 1 g/m², uncoated stock takes roughly twice that, and metallic inks more again. The presets are typical starting points, so replace them with your supplier’s figure or one measured on a past job. On short runs the ink left in the rollers can outweigh what reaches the paper.',
  tags: [
    'ink consumption',
    'ink coverage',
    'ink mileage',
    'offset printing',
    'how much ink do i need',
    'print estimating',
    'spot color',
  ],
  equation:
    'ink (kg) = area (m²) × impressions × coverage × laydown (g/m²) ÷ 1000\ntotal = ink × (1 + waste) + setup ink per color\nlaydown (g/m²) = 1000 ÷ mileage (m²/kg)',
  sources: [
    {
      title: 'Interaction between offset ink and coated paper (2005)',
      url: 'https://doi.org/10.15376/frc.2005.2.1101',
    },
  ],
  inputs: {
    units: unitsInput('metric'),
    impressions: f.integer({
      label: 'Impressions',
      min: 1,
      max: 100_000_000,
      help: 'Sheets printed. Count both sides if the coverage is for one side.',
    }),
    width: length('Printed width', [0.5, 120, 20], [10, 3000, 500]),
    height: length('Printed height', [0.5, 120, 28], [10, 3000, 700]),
    inks: f.table({
      label: 'Inks',
      min: 1,
      max: 16,
      help: 'Leave own laydown blank unless one ink needs a different rate from the stock’s.',
      columns: {
        name: f.text({ label: 'Ink', maxLength: 40, default: '' }),
        coverage: f.percent({ label: 'Coverage', min: 0, max: 100 }),
        own: f.optional(
          f.number({
            label: 'Own laydown',
            unit: 'g/m²',
            min: 0.1,
            max: 500,
            help: 'Overrides the stock’s laydown for this ink.',
          }),
        ),
      },
    }),
    stock: f.choice({
      label: 'Stock or ink',
      default: 'coated',
      options: {
        coated: 'Coated paper',
        uncoated: 'Uncoated paper',
        metallic: 'Metallic or opaque ink',
      },
    }),
    laydown: f.number({
      label: 'Laydown at full coverage',
      unit: 'g/m²',
      min: 0.1,
      max: 500,
      default: 1.2,
      follows: { stock: { uncoated: { default: 2.2 }, metallic: { default: 4 } } },
    }),
    waste: f.percent({ label: 'Waste allowance', min: 0, max: 100, default: 10 }),
    setup: f.number({
      label: 'Setup ink per color',
      unit: 'lb',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      follows: { units: { metric: { unit: 'kg' } } },
      help: 'Ink lost in the fountain and rollers at each start.',
    }),
    price: f.optional(
      f.money({
        label: 'Ink price per lb',
        min: 0,
        max: 10000,
        advanced: true,
        follows: { units: { metric: { label: 'Ink price per kg' } } },
      }),
    ),
  },
  outputs: {
    total: mass('Total ink'),
    cost: f.optional(f.money({ label: 'Ink cost' })),
    perThousand: mass('Ink per 1,000 impressions'),
    coverage: f.percent({ label: 'Combined coverage', decimals: 1 }),
    area: f.number({
      label: 'Area run',
      unit: 'ft²',
      decimals: 0,
      follows: { units: { metric: { unit: 'm²' } } },
    }),
    byInk: f.table({
      label: 'By ink',
      columns: { ink: f.text({ label: 'Ink' }), amount: mass('Amount') },
    }),
  },
  compute: (i) => {
    const us = i.units === 'imperial';
    const m = (us ? MM_PER_IN : 1) / 1000;
    const area = i.width * m * i.height * m * i.impressions;
    const out = (kg: number) => (us ? kg / KG_PER_LB : kg);
    const byInk = i.inks.map((r, n) => {
      const kg = ((area * r.coverage) / 100) * ((r.own ?? i.laydown) / 1000) * (1 + i.waste / 100);
      return {
        ink: r.name.trim() || `Ink ${n + 1}`,
        amount: r.coverage > 0 ? out(kg) + i.setup : 0,
      };
    });
    const total = sum(byInk.map((r) => r.amount));
    return {
      total,
      cost: i.price === null ? null : total * i.price,
      perThousand: (total / i.impressions) * 1000,
      coverage: sum(i.inks.map((r) => r.coverage)),
      area: us ? area / 0.09290304 : area,
      byInk,
    };
  },
  examples: [
    {
      title: 'Four-color brochure run',
      inputs: {
        impressions: 20000,
        inks: [
          { name: 'Cyan', coverage: 25 },
          { name: 'Magenta', coverage: 20 },
          { name: 'Yellow', coverage: 20 },
          { name: 'Black', coverage: 15 },
        ],
        price: 18,
      },
      outputs: {
        area: 7000,
        coverage: 80,
        total: 7.392,
        cost: 133.056,
        perThousand: 0.3696,
        byInk: [{ amount: 2.31 }, { amount: 1.848 }, { amount: 1.848 }, { amount: 1.386 }],
      },
    },
    {
      title: 'Black text on uncoated paper',
      inputs: {
        impressions: 10000,
        width: 500,
        height: 1000,
        stock: 'uncoated',
        waste: 0,
        setup: 0.25,
        inks: [{ coverage: 10 }],
      },
      outputs: { total: 1.35, byInk: [{ ink: 'Ink 1', amount: 1.35 }] },
    },
    {
      title: 'Gold ink on packaging',
      inputs: {
        impressions: 5000,
        width: 400,
        height: 500,
        stock: 'metallic',
        waste: 20,
        inks: [
          { name: 'Gold', coverage: 50 },
          { name: 'Varnish', coverage: 100, own: 1.5 },
        ],
      },
      outputs: { total: 4.2 },
    },
    {
      title: 'Spot color in inches and pounds',
      inputs: {
        units: 'imperial',
        impressions: 10000,
        width: 24,
        height: 36,
        laydown: 1.5,
        waste: 0,
        inks: [{ name: 'Blue', coverage: 40 }],
      },
      outputs: { area: 60000, total: 7.373381 },
    },
  ],
});

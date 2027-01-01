import { defineFormula, f } from 'formulast';
import { need, up } from '../_shared/units';

export default defineFormula({
  title: 'Embroidery pricing',
  summary: 'Estimates machine run time and a price for an embroidery order from its stitch count.',
  about:
    'Stitching time is the stitch count divided by the speed your machine really averages, which is usually below its rated top speed. Color changes and hooping are added to every run, and a multi-head machine sews several pieces in one run. Price the work per thousand stitches or per hour of machine time, with an optional minimum per piece. Garment and supply costs are added per piece, and setup or digitizing once per order. Rates vary widely between shops, so enter your own. The hourly earnings figure helps check that a per-stitch rate pays for the machine time.',
  tags: [
    'embroidery',
    'machine embroidery',
    'stitch count',
    'digitizing',
    'pricing',
    'quote',
    'how much to charge embroidery',
  ],
  equation:
    'time per run = stitches ÷ speed + color changes × time per change + hooping\nruns = ceil(pieces ÷ heads)\ncharge per piece = max(minimum, stitches ÷ 1000 × rate) or max(minimum, hours per piece × hourly rate)\ntotal = pieces × (charge + garment and supplies) + setup',
  sources: [
    {
      title: 'Stitch Toolbox, How to price embroidery',
      url: 'https://stitchtoolbox.com/guides/how-to-price-embroidery',
    },
    {
      title: 'DAX, How to Price Embroidery by Stitch Count, Machine Time, and Digitizing Fees',
      url: 'https://www.daxshow.com/page/embroidery-pricing-stitch-digitizing/',
    },
  ],
  inputs: {
    stitches: f.integer({ label: 'Stitch count', min: 100, max: 1000000 }),
    pieces: f.integer({ label: 'Number of pieces', min: 1, max: 100000 }),
    method: f.choice({
      label: 'Price by',
      default: 'stitches',
      options: { stitches: 'Rate per 1,000 stitches', time: 'Rate per machine hour' },
    }),
    rate: f.optional(
      f.money({
        label: 'Rate per 1,000 stitches',
        min: 0,
        max: 1000,
        when: { method: 'stitches' },
      }),
    ),
    hourly: f.optional(
      f.money({ label: 'Rate per machine hour', min: 0, max: 10000, when: { method: 'time' } }),
    ),
    minimum: f.money({ label: 'Minimum charge per piece', min: 0, max: 10000, default: 0 }),
    setup: f.money({
      label: 'Setup and digitizing fee',
      min: 0,
      max: 100000,
      default: 0,
      help: 'Charged once for the order.',
    }),
    garment: f.money({
      label: 'Garment and supplies per piece',
      min: 0,
      max: 10000,
      default: 0,
      help: 'The amount you charge for the blank and any supplies, added to each piece.',
    }),
    speed: f.number({
      label: 'Average machine speed',
      unit: 'stitches/min',
      min: 100,
      max: 2000,
      default: 700,
    }),
    heads: f.integer({ label: 'Machine heads', min: 1, max: 60, default: 1 }),
    hooping: f.number({
      label: 'Hooping time per run',
      unit: 'min',
      min: 0,
      max: 120,
      default: 1,
      help: 'Time the machine stands still to load and unload one run.',
    }),
    colors: f.integer({ label: 'Color changes', min: 0, max: 200, default: 0, advanced: true }),
    perColor: f.number({
      label: 'Time per color change',
      unit: 's',
      min: 0,
      max: 600,
      default: 10,
      advanced: true,
    }),
  },
  outputs: {
    total: f.money({ label: 'Order total' }),
    perPiece: f.money({ label: 'Price per piece', help: 'Includes a share of the setup fee.' }),
    charge: f.money({ label: 'Embroidery charge per piece' }),
    minimumUsed: f.boolean({ label: 'Minimum charge applied' }),
    embroidery: f.money({ label: 'Embroidery for the order' }),
    goods: f.optional(f.money({ label: 'Garments and supplies for the order' })),
    stitchTime: f.number({ label: 'Stitching time per run', unit: 'min' }),
    runTime: f.number({ label: 'Total time per run', unit: 'min' }),
    runs: f.integer({ label: 'Machine runs' }),
    hours: f.number({ label: 'Machine time for the order', unit: 'h' }),
    perHour: f.number({ label: 'Pieces per hour' }),
    earned: f.money({
      label: 'Embroidery earned per machine hour',
      help: 'Leaves out garments, supplies, and the setup fee.',
    }),
  },
  compute: (i) => {
    const stitchTime = i.stitches / i.speed;
    const runTime = stitchTime + (i.colors * i.perColor) / 60 + i.hooping;
    const runs = up(i.pieces / i.heads);
    const hours = (runs * runTime) / 60;
    const raw =
      i.method === 'stitches'
        ? (i.stitches / 1000) * need(i.rate, 'Enter your rate per 1,000 stitches.', 'rate')
        : (hours / i.pieces) * need(i.hourly, 'Enter your rate per machine hour.', 'hourly');
    const charge = Math.max(raw, i.minimum);
    const embroidery = charge * i.pieces;
    const goods = i.garment * i.pieces;
    const total = embroidery + goods + i.setup;
    return {
      total,
      perPiece: total / i.pieces,
      charge,
      minimumUsed: i.minimum > raw,
      embroidery,
      goods: goods > 0 ? goods : null,
      stitchTime,
      runTime,
      runs,
      hours,
      perHour: i.pieces / hours,
      earned: embroidery / hours,
    };
  },
  examples: [
    {
      title: 'Left-chest logos on 24 polos',
      inputs: {
        stitches: 8000,
        pieces: 24,
        rate: 1.25,
        minimum: 6,
        setup: 45,
        garment: 14,
        speed: 800,
      },
      outputs: {
        total: 621.0,
        perPiece: 25.875,
        charge: 10.0,
        minimumUsed: false,
        stitchTime: 10.0,
        runTime: 11.0,
        runs: 24,
        hours: 4.4,
        earned: 54.54545454545455,
      },
    },
    {
      title: 'Small monogram at the minimum',
      inputs: { stitches: 2500, pieces: 6, rate: 1.5, minimum: 6, colors: 2, perColor: 30 },
      outputs: {
        total: 36.0,
        perPiece: 6.0,
        charge: 6.0,
        minimumUsed: true,
        stitchTime: 3.5714285714285716,
        runTime: 5.571428571428571,
        runs: 6,
        hours: 0.5571428571428572,
        earned: 64.61538461538461,
      },
    },
    {
      title: 'Caps on a four-head machine, by the hour',
      inputs: {
        stitches: 6000,
        pieces: 50,
        method: 'time',
        hourly: 90,
        heads: 4,
        hooping: 3,
        speed: 750,
      },
      outputs: {
        total: 214.5,
        perPiece: 4.29,
        charge: 4.29,
        minimumUsed: false,
        stitchTime: 8.0,
        runTime: 11.0,
        runs: 13,
        hours: 2.3833333333333333,
        earned: 90.0,
      },
    },
  ],
  refusals: [
    { inputs: { stitches: 8000, pieces: 10 }, message: 'per 1,000 stitches' },
    { inputs: { stitches: 8000, pieces: 10, method: 'time' }, message: 'per machine hour' },
  ],
});

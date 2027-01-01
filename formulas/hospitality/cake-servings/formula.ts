import { check, defineFormula, f, sum } from 'formulast';
import { down } from '../_shared/common';

const SLICE = { wedding: 2, party: 3, generous: 4 };
const CM2 = 6.4516;

export default defineFormula({
  title: 'Cake servings',
  summary:
    'Counts the servings in round, square, and sheet cakes, including cakes with several tiers.',
  about:
    'Add one row for each tier or cake. Servings are the top area divided by the footprint of a slice, rounded down for each tier. A wedding slice is about 1 by 2 inches and a party slice 1.5 by 2; a larger 2 by 2 option is also offered. Cakes 3 to 6 inches tall are cut the same way, and shorter single-layer cakes give half as many servings. Published charts often round to even numbers or assume a particular cutting pattern, so they can differ by a few servings. Leave out dummy tiers and any tier saved for later.',
  tags: [
    'cake serving chart',
    'wedding cake servings',
    'tiered cake',
    'sheet cake servings',
    'how many does a cake serve',
    'catering',
    'wedding',
  ],
  equation:
    'area = π × (diameter ÷ 2)² for round, width × length otherwise\nservings = floor(area ÷ slice area), halved for a short cake',
  sources: [
    {
      title: 'Wilton, Cake Baking and Serving Guide (slice sizes)',
      url: 'https://wilton.com/baking-inspiration/cake-baking-serving-guide/',
    },
  ],
  inputs: {
    units: f.choice({
      label: 'Units',
      options: { us: 'Inches', metric: 'Centimeters' },
      default: 'us',
    }),
    tiers: f.table({
      label: 'Tiers or cakes',
      min: 1,
      max: 20,
      columns: {
        shape: f.choice({
          label: 'Shape',
          options: { round: 'Round', square: 'Square', sheet: 'Rectangle' },
          default: 'round',
        }),
        width: f.number({
          label: 'Diameter or width',
          unit: 'in',
          min: 2,
          max: 60,
          follows: { units: { metric: { unit: 'cm', min: 5, max: 150 } } },
        }),
        length: f.optional(
          f.number({
            label: 'Length',
            help: 'For rectangles only.',
            unit: 'in',
            min: 2,
            max: 100,
            follows: { units: { metric: { unit: 'cm', min: 5, max: 250 } } },
          }),
        ),
      },
    }),
    slice: f.choice({
      label: 'Slice size',
      options: {
        wedding: 'Wedding (1 × 2 in)',
        party: 'Party (1.5 × 2 in)',
        generous: 'Generous (2 × 2 in)',
      },
      default: 'wedding',
    }),
    short: f.boolean({ label: 'Short cake, under 3 in (7.5 cm) tall', default: false }),
    guests: f.optional(f.integer({ label: 'Guests to serve', min: 1, max: 100000 })),
  },
  outputs: {
    servings: f.integer({ label: 'Total servings' }),
    spare: f.optional(f.integer({ label: 'Servings to spare', help: 'Negative when short.' })),
    wedding: f.integer({ label: 'At wedding size' }),
    party: f.integer({ label: 'At party size' }),
    breakdown: f.table({
      label: 'By tier',
      columns: {
        tier: f.text({ label: 'Tier' }),
        area: f.number({
          label: 'Area',
          unit: 'sq in',
          decimals: 0,
          follows: { units: { metric: { unit: 'cm²' } } },
        }),
        servings: f.integer({ label: 'Servings' }),
      },
    }),
  },
  compute: ({ units, tiers, slice, short, guests }) => {
    const metric = units === 'metric';
    const k = metric ? CM2 : 1;
    const scale = short ? 0.5 : 1;
    const areas = tiers.map((t, i) => {
      if (t.shape === 'round') return (Math.PI * t.width ** 2) / 4;
      if (t.shape === 'square') return t.width ** 2;
      check(t.length !== null, `Enter the length of tier ${i + 1}.`, 'tiers');
      return t.width * t.length;
    });
    const cut = (a: number, s: number) => down((a / k / s) * scale);
    const all = (s: number) => sum(areas.map((a) => cut(a, s)));
    const servings = all(SLICE[slice]);
    const u = metric ? 'cm' : 'in';
    return {
      servings,
      spare: guests === null ? null : servings - guests,
      wedding: all(SLICE.wedding),
      party: all(SLICE.party),
      breakdown: tiers.map((t, i) => ({
        tier: t.shape === 'sheet' ? `${t.width} × ${t.length} ${u}` : `${t.width} ${u} ${t.shape}`,
        area: areas[i],
        servings: cut(areas[i], SLICE[slice]),
      })),
    };
  },
  examples: [
    {
      title: 'Three-tier round wedding cake',
      inputs: { tiers: [{ width: 6 }, { width: 8 }, { width: 10 }], guests: 75 },
      // 28.27, 50.27, 78.54 sq in
      outputs: {
        servings: 78,
        spare: 3,
        party: 51,
        breakdown: [{ servings: 14 }, { servings: 25 }, { servings: 39 }],
      },
    },
    {
      title: 'Half sheet for a party',
      inputs: { tiers: [{ shape: 'sheet', width: 12, length: 18 }], slice: 'party' },
      outputs: { servings: 72, wedding: 108 },
    },
    {
      title: 'Single-layer square cake',
      inputs: { tiers: [{ shape: 'square', width: 8 }], slice: 'generous', short: true },
      outputs: { servings: 8 },
    },
    {
      title: 'Round cake in centimeters',
      inputs: { units: 'metric', tiers: [{ width: 25.4 }] },
      outputs: { servings: 39 },
    },
  ],
  refusals: [{ inputs: { tiers: [{ shape: 'sheet', width: 9 }] }, message: 'length of tier 1' }],
});

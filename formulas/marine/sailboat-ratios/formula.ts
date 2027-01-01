import { check, defineFormula, f } from 'formulast';
import { FOOT, LB, metric, SPONBERG, unitsIn } from '../_shared/sea';

const len = { unit: 'ft', min: 2, max: 500, follows: metric('m', { min: 0.6, max: 150 }) };

export default defineFormula({
  title: 'Sailboat ratios',
  summary:
    'Compares sailboats by their sail area, displacement-length, comfort, and capsize ratios.',
  about:
    'These ratios put monohulls of different sizes on one scale. Sail area to displacement measures power: about 15 or less for motorsailers and 16 to 17 for coastal cruisers. Displacement-length measures heft. Ted Brewer’s comfort ratio hints at how gentle the motion is, with moderate ocean cruisers in the 30s. A capsize screening value of 2 or less is the traditional mark for offshore boats, though it ignores ballast placement and hull form. Use the upwind sail area, usually mainsail plus foretriangle.',
  tags: [
    'sa/d ratio',
    'displacement length ratio',
    'comfort ratio',
    'capsize screening',
    'd/l ratio',
    'sail area displacement',
    'brewer comfort ratio',
  ],
  equation:
    'SA/D = sail area ÷ (D ÷ 64)^(2/3)\nD/L = (D ÷ 2240) ÷ (0.01 × LWL)³\ncomfort = D ÷ (0.65 × (0.7 LWL + 0.3 LOA) × beam^1.333)\ncapsize = beam ÷ (D ÷ 64)^(1/3)\nD in lb, lengths in ft, area in ft²',
  sources: [
    SPONBERG,
    {
      title: 'Daniel Spurr, Understanding the Ratios in Specs, Good Old Boat',
      url: 'https://goodoldboat.com/understanding-the-ratios-in-specs/',
    },
  ],
  caution:
    'Rough comparisons for monohulls. A low capsize number doesn’t prove a boat is seaworthy. Look for a proper stability assessment.',
  inputs: {
    units: unitsIn('us'),
    displacement: f.number({
      label: 'Displacement',
      unit: 'lb',
      min: 100,
      max: 1e7,
      follows: metric('kg', { min: 50, max: 5e6 }),
    }),
    lwl: f.number({ label: 'Waterline length', ...len }),
    loa: f.number({ label: 'Length overall', ...len }),
    beam: f.number({ label: 'Maximum beam', ...len }),
    sail: f.number({
      label: 'Sail area',
      unit: 'ft²',
      min: 10,
      max: 100000,
      follows: metric('m²', { min: 1, max: 10000 }),
    }),
    ballast: f.optional(
      f.number({
        label: 'Ballast',
        unit: 'lb',
        min: 0,
        max: 1e7,
        follows: metric('kg', { max: 5e6 }),
      }),
    ),
  },
  outputs: {
    sad: f.number({ label: 'Sail area to displacement', decimals: 1 }),
    dlr: f.number({ label: 'Displacement-length ratio', decimals: 0 }),
    weightClass: f.text({ label: 'Displacement class' }),
    comfort: f.number({ label: 'Comfort ratio', decimals: 1 }),
    capsize: f.number({ label: 'Capsize screening value', decimals: 2 }),
    screen: f.text({ label: 'Capsize screen' }),
    ballastRatio: f.optional(f.percent({ label: 'Ballast ratio', decimals: 0 })),
    hullSpeed: f.number({ label: 'Hull speed', unit: 'kt', decimals: 1 }),
  },
  compute: (i) => {
    check(i.loa >= i.lwl, 'Length overall can’t be shorter than the waterline.', 'loa');
    check(i.beam < i.loa, 'The beam should be less than the length overall.', 'beam');
    check(
      i.ballast === null || i.ballast < i.displacement,
      'Ballast must be less than the displacement.',
      'ballast',
    );
    const m = i.units === 'metric';
    const L = m ? 1 / FOOT : 1;
    const d = m ? i.displacement / LB : i.displacement;
    const [lwl, loa, beam] = [i.lwl * L, i.loa * L, i.beam * L];
    const vol = d / 64;
    const dlr = d / 2240 / (0.01 * lwl) ** 3;
    const capsize = beam / Math.cbrt(vol);
    return {
      sad: (i.sail * L * L) / vol ** (2 / 3),
      dlr,
      weightClass:
        dlr < 100
          ? 'Ultralight'
          : dlr < 200
            ? 'Light'
            : dlr < 300
              ? 'Moderate'
              : dlr < 400
                ? 'Heavy'
                : 'Very heavy',
      comfort: d / (0.65 * (0.7 * lwl + 0.3 * loa) * beam ** 1.333),
      capsize,
      screen: capsize <= 2 ? '2 or less' : 'Above 2',
      ballastRatio: i.ballast === null ? null : (i.ballast / i.displacement) * 100,
      hullSpeed: 1.34 * Math.sqrt(lwl),
    };
  },
  examples: [
    {
      title: '35 ft cruiser',
      inputs: { displacement: 15000, lwl: 29, loa: 35, beam: 11, sail: 620, ballast: 6000 },
      outputs: {
        sad: 16.30988252,
        dlr: 274.5675744,
        comfort: 30.65142971,
        capsize: 1.784112585,
        weightClass: 'Moderate',
        ballastRatio: 40,
      },
    },
    {
      title: 'Good Old Boat capsize example',
      inputs: { displacement: 15000, lwl: 29, loa: 35, beam: 11, sail: 600 },
      outputs: { capsize: 1.78 },
      tolerance: 0.006,
    },
    {
      title: 'Wide modern cruiser in metric',
      inputs: { units: 'metric', displacement: 7000, lwl: 10.5, loa: 11.3, beam: 3.9, sail: 65 },
      outputs: {
        sad: 18.05989472,
        dlr: 168.5238111,
        comfort: 22.53369689,
        capsize: 2.055727454,
        screen: 'Above 2',
      },
    },
  ],
});

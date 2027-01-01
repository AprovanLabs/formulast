import { check, defineFormula, f } from 'formulast';
import { need } from '../_shared/geo';

/** Cubic meters per cubic unit. */
const CUBIC = { m: 1, cm: 1e-6, mm: 1e-9, ft: 0.3048 ** 3, in: 0.0254 ** 3 };
const GALLON = 0.003785411784;

/** Lengths carry the unit chosen for them. */
const measured = {
  unit: 'm',
  follows: {
    unit: { cm: { unit: 'cm' }, mm: { unit: 'mm' }, ft: { unit: 'ft' }, in: { unit: 'in' } },
  },
};

/** Area of a circular segment of height h. */
function segment(r: number, h: number): number {
  if (h <= 0) return 0;
  if (h >= 2 * r) return Math.PI * r * r;
  if (h > r) return Math.PI * r * r - segment(r, 2 * r - h);
  const t = 4 * Math.asin(Math.sqrt(h / (2 * r)));
  const lens = t < 0.01 ? (t ** 3 / 6) * (1 - (t * t) / 20 + t ** 4 / 840) : t - Math.sin(t);
  return (r * r * lens) / 2;
}
const cap = (r: number, h: number) => (Math.PI * h * h * (3 * r - h)) / 3;

export default defineFormula({
  title: 'Tank fill volume',
  summary: 'Finds how much liquid is in a partly filled tank from the depth of the liquid.',
  about:
    'In a tank lying on its side, each centimeter of depth holds a different amount, so a dipstick reading isn’t proportional to volume. Enter the inside dimensions and the liquid depth measured from the bottom. For a capsule, the length covers only the straight cylindrical section between the rounded ends. The table gives a dipstick chart in tenths of the full depth. Wall thickness, internal fittings, and tilt are ignored.',
  tags: [
    'horizontal tank',
    'fuel tank',
    'dipstick',
    'partial volume',
    'cylinder volume',
    'tank capacity',
    'strapping table',
    'how full is my tank',
  ],
  equation:
    'horizontal cylinder: V = L [r² acos((r − h)/r) − (r − h)√(2rh − h²)]\nsphere: V = ⅓πh²(3r − h)\nvertical cylinder: V = πr²h',
  headline: { unit: { ft: 'gallons', in: 'gallons' } },
  inputs: {
    shape: f.choice({
      label: 'Tank shape',
      default: 'horizontal',
      options: {
        horizontal: 'Horizontal cylinder',
        capsule: 'Horizontal capsule (rounded ends)',
        vertical: 'Vertical cylinder',
        sphere: 'Sphere',
      },
    }),
    unit: f.choice({
      label: 'Measured in',
      default: 'm',
      options: { m: 'Meters', cm: 'Centimeters', mm: 'Millimeters', ft: 'Feet', in: 'Inches' },
    }),
    diameter: f.number({ label: 'Inside diameter', min: 0.001, max: 1e6, ...measured }),
    length: f.optional(
      f.number({
        label: 'Length or height',
        help: 'Height for a vertical tank; for a capsule, only the straight section.',
        when: { shape: ['horizontal', 'capsule', 'vertical'] },
        ...measured,
        min: 0.001,
        max: 1e6,
      }),
    ),
    depth: f.number({ label: 'Liquid depth', min: 0, max: 1e6, ...measured }),
  },
  outputs: {
    liters: f.number({ label: 'Liquid volume', unit: 'L' }),
    gallons: f.number({ label: 'Liquid volume in US gallons', unit: 'gal' }),
    filled: f.percent({ label: 'Filled', decimals: 1 }),
    capacity: f.number({ label: 'Full capacity', unit: 'L' }),
    capacityGallons: f.number({ label: 'Full capacity in US gallons', unit: 'gal' }),
    empty: f.number({ label: 'Space left', unit: 'L' }),
    cubic: f.number({ label: 'Liquid volume in cubic meters', unit: 'm³' }),
    chart: f.table({
      label: 'Dipstick chart',
      columns: {
        depth: f.number({ label: 'Depth', ...measured }),
        liters: f.number({ label: 'Liters', decimals: 1 }),
        gallons: f.number({ label: 'US gallons', decimals: 1 }),
        filled: f.percent({ label: 'Filled', decimals: 1 }),
      },
    }),
  },
  compute: ({ shape, unit, diameter: d, length, depth }) => {
    const r = d / 2;
    const L =
      shape === 'sphere'
        ? 0
        : need(length, 'length', shape === 'vertical' ? 'tank height' : 'tank length');
    const full = shape === 'vertical' ? L : d;
    check(depth <= full, `The depth can’t exceed ${full}, the inside height of the tank.`, 'depth');
    const k = CUBIC[unit];
    const vol = (h: number) =>
      k *
      (shape === 'vertical'
        ? Math.PI * r * r * h
        : shape === 'sphere'
          ? cap(r, h)
          : segment(r, h) * L + (shape === 'capsule' ? cap(r, h) : 0));
    const total = vol(full);
    const v = Math.min(total, vol(depth));
    return {
      liters: v * 1000,
      gallons: v / GALLON,
      filled: (100 * v) / total,
      capacity: total * 1000,
      capacityGallons: total / GALLON,
      empty: (total - v) * 1000,
      cubic: v,
      chart: Array.from({ length: 11 }, (_, i) => {
        const h = i === 10 ? full : (full * i) / 10;
        const w = vol(h);
        return { depth: h, liters: w * 1000, gallons: w / GALLON, filled: (100 * w) / total };
      }),
    };
  },
  examples: [
    {
      title: 'Horizontal water tank',
      inputs: { diameter: 1.5, length: 4, depth: 0.5 },
      outputs: { liters: 2062.551908, capacity: 7068.583471, filled: 29.17914058 },
    },
    {
      title: 'Fuel tank in inches',
      inputs: { unit: 'in', diameter: 48, length: 120, depth: 30 },
      outputs: { gallons: 618.0519022, capacityGallons: 940.0298018 },
    },
    {
      title: 'Capsule tank',
      inputs: { shape: 'capsule', diameter: 2, length: 5, depth: 0.8 },
      outputs: { cubic: 7.341850285 },
    },
    {
      title: 'Vertical tank, half full',
      inputs: { shape: 'vertical', unit: 'cm', diameter: 100, length: 200, depth: 100 },
      outputs: { liters: 785.3981634, filled: 50 },
    },
    {
      title: 'Spherical tank',
      inputs: { shape: 'sphere', diameter: 3, depth: 1 },
      outputs: { cubic: 3.665191429 },
    },
  ],
  refusals: [{ inputs: { diameter: 1, length: 2, depth: 1.5 }, message: 'can’t exceed' }],
});

import { check, defineFormula, f } from 'formulast';
import {
  KN_PER_TONNE,
  KN_PER_US_TON,
  length,
  lengthOut,
  MM_PER_IN,
  MPA_PER_KSI,
  measure,
  need,
  PRESS_CAUTION,
  result,
  unitsField,
} from '../_shared/shop';

export default defineFormula({
  title: 'Punching force',
  summary: 'Estimates the force needed to punch or blank a profile out of sheet metal.',
  about:
    'Cutting force is the length of the cut edge times sheet thickness times shear strength, for a flat punch that cuts the whole outline at once. If you only know tensile strength, about 80% of it is a common approximation for steel. The default shear strength is typical of mild steel. Punches ground with a shear angle lower the peak force. Stripping force, which pulls the punch back out, is shown separately at 10% of cutting force; published estimates run from about 5% to 20%. The suggested press capacity adds a 20% reserve to the cutting force for tool wear and material variation.',
  tags: [
    'blanking force',
    'punch tonnage',
    'press tonnage',
    'shear force',
    'stamping',
    'stripping force',
    'sheet metal',
    'how much force to punch a hole',
  ],
  equation:
    'F = L × t × τ × n\nL = πd (round), 2(a + b) (rectangle), 2(a − b) + πb (slot)\nτ ≈ 0.8 × tensile strength\nstripping ≈ 0.1F',
  sources: [
    {
      title: 'R&F Machinery: Sheet Metal Punch Force Calculator',
      url: 'https://www.rollandform.com/calculators/punch-force-calculator/',
    },
    {
      title: 'NPTEL, Metal Forming and Powder Metallurgy, lecture 5: punching and blanking',
    },
  ],
  caution: PRESS_CAUTION,
  inputs: {
    units: unitsField('Metric (mm, tonnes)', 'US (in, US tons)'),
    shape: f.choice({
      label: 'Profile',
      default: 'round',
      options: {
        round: 'Round',
        rect: 'Rectangle or square',
        slot: 'Slot with round ends',
        custom: 'Known perimeter',
      },
    }),
    diameter: f.optional(length('Diameter', 0.5, 5000, { when: { shape: 'round' } })),
    long: f.optional(
      length('Profile length', 0.5, 10000, {
        when: { shape: ['rect', 'slot'] },
        help: 'Overall length, end to end.',
      }),
    ),
    wide: f.optional(length('Profile width', 0.5, 10000, { when: { shape: ['rect', 'slot'] } })),
    perimeter: f.optional(length('Cut perimeter', 1, 50000, { when: { shape: 'custom' } })),
    thickness: length('Sheet thickness', 0.05, 50),
    strength: measure('Shear strength', ['MPa', 'ksi', MPA_PER_KSI], 10, 2500, {
      default: 345,
      us: 50,
      help: 'Mild steel is about 345 MPa (50 ksi). If unknown, use about 80% of tensile strength.',
    }),
    count: f.integer({ label: 'Punches cutting at once', min: 1, max: 500, default: 1 }),
    reserve: f.percent({ label: 'Press reserve', min: 0, max: 100, default: 20, advanced: true }),
  },
  outputs: {
    tonnage: result('Cutting force', 'tonnes', 'US tons', 2),
    force: result('Same force', 'kN', 'lbf', 1, 0),
    press: result('Press capacity with reserve', 'tonnes', 'US tons', 2),
    stripping: result('Stripping force (approx.)', 'tonnes', 'US tons', 2),
    cutLength: lengthOut('Total cut length'),
  },
  compute: (i) => {
    let l: number;
    if (i.shape === 'round') l = Math.PI * need(i.diameter, 'diameter', 'diameter');
    else if (i.shape === 'custom') l = need(i.perimeter, 'perimeter', 'cut perimeter');
    else {
      const a = need(i.long, 'long', 'profile length');
      const b = need(i.wide, 'wide', 'profile width');
      if (i.shape === 'slot') check(a >= b, 'The slot length must be at least its width.', 'long');
      l = i.shape === 'rect' ? 2 * (a + b) : 2 * (a - b) + Math.PI * b;
    }
    l *= i.count;
    const us = i.units === 'us';
    const mm = us ? MM_PER_IN : 1;
    const shear = i.strength;
    const kn = (l * mm * i.thickness * mm * shear * (us ? MPA_PER_KSI : 1)) / 1000;
    const tonnage = kn / (us ? KN_PER_US_TON : KN_PER_TONNE);
    return {
      tonnage,
      force: us ? tonnage * 2000 : kn,
      press: tonnage * (1 + i.reserve / 100),
      stripping: 0.1 * tonnage,
      cutLength: l,
    };
  },
  examples: [
    {
      title: '20 mm hole in 3 mm mild steel',
      inputs: { diameter: 20, thickness: 3 },
      outputs: {
        tonnage: 6.631313234,
        force: 65.03096793,
        press: 7.957575881,
        stripping: 0.6631313234,
        cutLength: 62.83185307,
      },
    },
    {
      title: '1 in hole in 1/8 in sheet',
      inputs: { units: 'us', diameter: 1, thickness: 0.125, count: 4 },
      outputs: { tonnage: 39.26990817, force: 78539.81634, press: 47.1238898 },
    },
    {
      title: 'Rectangular aluminum blank',
      inputs: { shape: 'rect', long: 50, wide: 30, thickness: 2, strength: 160 },
      outputs: {
        tonnage: 5.22094701,
        force: 51.2,
        press: 6.265136413,
        stripping: 0.522094701,
        cutLength: 160,
      },
    },
    {
      title: 'Slot',
      inputs: { shape: 'slot', long: 40, wide: 10, thickness: 2 },
      outputs: {
        tonnage: 6.432062867,
        force: 63.07698931,
        press: 7.71847544,
        stripping: 0.6432062867,
        cutLength: 91.41592654,
      },
    },
    {
      title: 'Irregular blank',
      inputs: { shape: 'custom', perimeter: 126, thickness: 2, strength: 400, reserve: 30 },
      outputs: {
        tonnage: 10.27873943,
        force: 100.8,
        press: 13.36236125,
        stripping: 1.027873943,
        cutLength: 126,
      },
    },
  ],
  refusals: [
    { inputs: { shape: 'slot', long: 5, wide: 10, thickness: 1 }, message: 'at least its width' },
  ],
});

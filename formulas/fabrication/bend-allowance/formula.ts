import { check, defineFormula, f, radians, sum } from 'formulast';
import { length, lengthOut, unitsField } from '../_shared/shop';

export default defineFormula({
  title: 'Bend allowance',
  summary: 'Works out the bend allowance, bend deduction, and flat length of a sheet metal part.',
  about:
    'Use this to size a flat blank before bending. The bend angle is how far the sheet turns from flat, so a 30° bend leaves 150° between the flanges. Flanges are outside dimensions taken to the apex where the outer faces meet. Some drawings and CAD systems instead measure bends past 90° to a plane tangent to the outside of the bend; choose that convention to match them. The K-factor places the neutral axis as a share of thickness from the inside face. The default of 0.446 is a common average for air-bent mild steel, and a test bend on your own tooling gives a better value. Every bend in the part is assumed to share the same angle and radius. Springback is not included.',
  tags: [
    'bend deduction',
    'k-factor',
    'flat pattern',
    'outside setback',
    'sheet metal',
    'press brake',
    'flat length',
    'how long to cut sheet metal',
  ],
  equation:
    'BA = θ × (R + K × T)  (θ in radians)\nOSSB = tan(θ ÷ 2) × (R + T)\nBD = 2 × OSSB − BA\nflat length = sum of flanges − bends × BD',
  sources: [
    {
      title: 'Steve Benson, Sheet metal bending calculation basics, The Fabricator',
      url: 'https://www.thefabricator.com/thefabricator/article/bending/sheet-metal-bending-calculation-basics',
    },
    {
      title: 'Ansys Discovery: Using a Bend Deduction Table',
      url: 'https://ansyshelp.ansys.com/public/Views/Secured/corp/v252/en/discovery/Discovery/user_manual/sheetmetal_benddeductiontable.html',
    },
  ],
  inputs: {
    units: unitsField(),
    thickness: length('Material thickness', 0.1, 100),
    radius: length('Inside bend radius', 0, 2000),
    angle: f.number({
      label: 'Bend angle',
      unit: '°',
      min: 1,
      max: 165,
      default: 90,
      help: 'Measured from flat: 180° minus the included angle between the flanges.',
    }),
    kFactor: f.number({ label: 'K-factor', min: 0.2, max: 0.5, step: 0.01, default: 0.446 }),
    flanges: f.list({
      label: 'Outside flange lengths',
      of: length('Flange', 0.1, 20000),
      min: 0,
      max: 20,
      default: [],
      help: 'One length per flat side, in order. Two lengths make one bend. Leave empty for the bend figures alone.',
    }),
    past90: f.choice({
      label: 'Flanges past 90° measured to',
      default: 'apex',
      options: { apex: 'Apex of the outer faces', tangent: 'Plane tangent to the bend' },
      help: 'Only matters for bends over 90°.',
    }),
  },
  outputs: {
    flat: f.optional(lengthOut('Flat length')),
    allowance: lengthOut('Bend allowance', 3),
    deduction: lengthOut('Bend deduction', 3),
    setback: lengthOut('Outside setback', 3),
    bends: f.optional(f.integer({ label: 'Bends' })),
  },
  compute: ({ thickness: t, radius: r, angle, kFactor, flanges, past90 }) => {
    const th = radians(angle);
    const allowance = th * (r + kFactor * t);
    const setback = (past90 === 'tangent' && angle > 90 ? 1 : Math.tan(th / 2)) * (r + t);
    const deduction = 2 * setback - allowance;
    check(flanges.length !== 1, 'Give at least two flange lengths, or none.', 'flanges');
    const n = flanges.length;
    flanges.forEach((l, k) => {
      const ends = k === 0 || k === n - 1 ? 1 : 2;
      check(l >= ends * setback, `Flange ${k + 1} is shorter than its bends need.`, 'flanges');
    });
    return {
      flat: n ? sum(flanges) - (n - 1) * deduction : null,
      allowance,
      deduction,
      setback,
      bends: n ? n - 1 : null,
    };
  },
  examples: [
    {
      title: '90° bracket in 2 mm steel',
      inputs: { thickness: 2, radius: 2, flanges: [50, 80] },
      outputs: { allowance: 4.542742977, deduction: 3.457257023, setback: 4.0, flat: 126.542743 },
    },
    {
      title: 'U channel in 0.075 in sheet',
      inputs: { units: 'us', thickness: 0.075, radius: 0.1, kFactor: 0.42, flanges: [1, 4, 1] },
      outputs: {
        allowance: 0.206559717,
        deduction: 0.143440283,
        setback: 0.175,
        flat: 5.713119434,
      },
    },
    {
      title: '45° bend without flanges',
      inputs: { thickness: 3, radius: 4, angle: 45, kFactor: 0.4 },
      outputs: { allowance: 4.08407045, deduction: 1.714919424, setback: 2.899494937, flat: null },
    },
    {
      title: '120° bend measured to the tangent',
      inputs: {
        thickness: 2,
        radius: 3,
        angle: 120,
        kFactor: 0.44,
        flanges: [40, 60],
        past90: 'tangent',
      },
      outputs: { allowance: 8.126252997, deduction: 1.873747003, setback: 5, flat: 98.126253 },
    },
  ],
  refusals: [{ inputs: { thickness: 2, radius: 2, flanges: [3, 50] }, message: 'shorter' }],
});

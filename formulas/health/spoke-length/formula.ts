import { check, defineFormula, f } from 'formulast';

const mm = (label: string, min: number, max: number, help?: string) =>
  f.number({ label, unit: 'mm', min, max, step: 0.1, help });

export default defineFormula({
  title: 'Spoke length',
  summary: 'Works out left and right spoke lengths for a bicycle wheel from hub, rim, and lacing.',
  about:
    'A spoke runs diagonally from a hole in the hub flange to a nipple in the rim. The effective rim diameter (ERD) is measured to where the spoke ends sit, and an error there carries straight into the result, so measure it or take it from the rim maker. Flange diameter is measured between the centers of opposite spoke holes. On a rear or disc-brake wheel the two flanges sit at different distances from the hub center, which gives different lengths and tensions. This applies to standard J-bend spokes. The tension ratio approximates the balance from flange spacing alone.',
  tags: [
    'spoke length',
    'spoke calculator',
    'wheel building',
    'erd',
    'lacing pattern',
    '3 cross',
    'what length spokes',
    'bicycle spokes',
    'hub flange',
    'cycling',
  ],
  equation:
    'length = √(d² + r₁² + r₂² − 2·r₁·r₂·cos α) − hole ÷ 2\nd = center to flange, r₁ = flange radius, r₂ = ERD ÷ 2\nα = 720° × crosses ÷ spokes',
  sources: [
    {
      title: 'Spoke: spoke length (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Spoke#Spoke_length',
    },
    { title: 'Damon Rinard, Spocalc', url: 'https://www.sheldonbrown.com/rinard/spocalc.htm' },
  ],
  inputs: {
    erd: mm(
      'Effective rim diameter (ERD)',
      250,
      800,
      'Measured to the spoke ends. About 600 mm for a typical 700c rim.',
    ),
    spokes: f.integer({ label: 'Number of spokes', min: 8, max: 48, step: 4, default: 32 }),
    crosses: f.integer({
      label: 'Crosses',
      min: 0,
      max: 5,
      default: 3,
      help: '0 for radial lacing.',
    }),
    leftFlange: mm('Left flange diameter', 25, 250, 'Between centers of opposite spoke holes.'),
    rightFlange: f.optional(
      mm('Right flange diameter', 25, 250, 'Leave blank if the same as the left.'),
    ),
    leftOffset: mm('Center to left flange', 5, 100),
    rightOffset: mm('Center to right flange', 5, 100, 'The drive side on a rear wheel.'),
    rightCrosses: f.optional(
      f.integer({
        label: 'Crosses on the right',
        min: 0,
        max: 5,
        advanced: true,
        help: 'Leave blank if the same as the left.',
      }),
    ),
    rimOffset: f.number({
      label: 'Rim hole offset',
      unit: 'mm',
      min: -10,
      max: 10,
      step: 0.5,
      default: 0,
      advanced: true,
      help: 'For asymmetric rims. Positive moves the holes toward the left.',
    }),
    hole: f.number({
      label: 'Spoke hole diameter',
      unit: 'mm',
      min: 0,
      max: 5,
      step: 0.1,
      default: 2.6,
      advanced: true,
    }),
  },
  outputs: {
    summary: f.text({ label: 'Spoke lengths' }),
    left: f.number({ label: 'Left spokes', unit: 'mm', decimals: 1 }),
    right: f.number({ label: 'Right spokes', unit: 'mm', decimals: 1 }),
    leftAngle: f.number({ label: 'Left bracing angle', unit: '°', decimals: 1 }),
    rightAngle: f.number({ label: 'Right bracing angle', unit: '°', decimals: 1 }),
    tension: f.percent({
      label: 'Tension on the looser side',
      decimals: 0,
      help: 'Approximate share of the tighter side’s tension.',
    }),
  },
  compute: ({
    erd,
    spokes,
    crosses,
    leftFlange,
    rightFlange,
    leftOffset,
    rightOffset,
    rightCrosses,
    rimOffset,
    hole,
  }) => {
    check(spokes % 2 === 0, 'Enter an even number of spokes.', 'spokes');
    const r2 = erd / 2;
    const side = (flange: number, d: number, k: number, field: string) => {
      const r1 = flange / 2;
      check(r1 < r2 - 20, 'The flange is too large for this rim.', 'erd');
      check(d > 0, 'The rim offset puts the holes outside a flange.', 'rimOffset');
      const a = (4 * Math.PI * k) / spokes;
      check(
        k === 0 || a <= Math.acos(r1 / r2) + 0.05,
        `Too many crosses for ${spokes} spokes. Use fewer crosses.`,
        field,
      );
      const flat = Math.sqrt(r1 * r1 + r2 * r2 - 2 * r1 * r2 * Math.cos(a));
      return { len: Math.hypot(flat, d) - hole / 2, angle: (Math.atan2(d, flat) * 180) / Math.PI };
    };
    const dl = leftOffset - rimOffset;
    const dr = rightOffset + rimOffset;
    const L = side(leftFlange, dl, crosses, 'crosses');
    const R = side(
      rightFlange ?? leftFlange,
      dr,
      rightCrosses ?? crosses,
      rightCrosses === null ? 'crosses' : 'rightCrosses',
    );
    return {
      summary: `Left ${Math.round(L.len)} mm, right ${Math.round(R.len)} mm`,
      left: L.len,
      right: R.len,
      leftAngle: L.angle,
      rightAngle: R.angle,
      tension: (Math.min(dl, dr) / Math.max(dl, dr)) * 100,
    };
  },
  examples: [
    {
      title: 'Rear wheel, 32 spokes, 3 cross',
      inputs: { erd: 600, leftFlange: 45, leftOffset: 35, rightOffset: 18 },
      outputs: { left: 292.9193462, right: 291.3841705, tension: 51.42857143 },
    },
    {
      title: '36 spokes, 3 cross',
      inputs: { erd: 602, spokes: 36, leftFlange: 39, leftOffset: 30, rightOffset: 30, hole: 2.2 },
      outputs: { left: 292.1775989 },
    },
    {
      title: 'Radial front wheel',
      inputs: { erd: 590, spokes: 20, crosses: 0, leftFlange: 38, leftOffset: 34, rightOffset: 34 },
      outputs: { left: 276.7863175, tension: 100 },
    },
    {
      title: 'Disc wheel with mixed lacing',
      inputs: {
        erd: 540,
        spokes: 28,
        crosses: 2,
        rightCrosses: 3,
        leftFlange: 58,
        rightFlange: 45,
        leftOffset: 24,
        rightOffset: 36,
        rimOffset: -3,
      },
      outputs: { left: 253.074035, right: 266.639584 },
    },
  ],
  refusals: [
    {
      inputs: { erd: 600, spokes: 20, crosses: 4, leftFlange: 45, leftOffset: 35, rightOffset: 18 },
      message: 'Too many crosses',
    },
  ],
});

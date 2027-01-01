import { check, defineFormula, f, radians } from 'formulast';
import { lengthText, M, must, unitsInput } from '../_shared/measures';

const ANGLES = { a45: 45, a22: 22.5, a11: 11.25, a30: 30, a60: 60, a72: 72 };

export default defineFormula({
  title: 'Pipe offset',
  summary:
    'Works out the travel and run of a simple or rolling pipe offset for a given fitting angle.',
  about:
    'An offset shifts a pipe sideways with two equal fittings. Travel is the diagonal between fitting centers, and run is how far the offset advances along the pipe. A rolling offset shifts in two directions at once, such as up and over, and uses the diagonal of those two shifts as its true offset. Subtract the take-off of both fittings to get the cut length. For two parallel pipes turning together, the spread between their fittings keeps the spacing even.',
  tags: [
    'pipe offset',
    'rolling offset',
    'pipefitting',
    'plumbing',
    'travel',
    '45 degree offset',
    'parallel offset',
    'conduit offset',
    'how to calculate pipe offset',
  ],
  equation:
    'true offset = √(rise² + roll²)\ntravel = offset ÷ sin θ\nrun = offset ÷ tan θ\ncut length = travel − 2 × take-off\nparallel spread = spacing × tan(θ ÷ 2)',
  inputs: {
    units: unitsInput('mm', 'in'),
    kind: f.choice({
      label: 'Offset type',
      default: 'simple',
      options: { simple: 'Simple offset', rolling: 'Rolling offset' },
    }),
    offset: M.mm.need('Offset', 1, 100000, {
      help: 'Center to center. For a rolling offset, the rise.',
    }),
    roll: M.mm.opt('Roll', 0, 100000, {
      when: { kind: 'rolling' },
      help: 'The sideways shift, at right angles to the rise.',
    }),
    angle: f.choice({
      label: 'Fitting angle',
      default: 'a45',
      options: {
        a45: '45°',
        a22: '22.5°',
        a11: '11.25°',
        a30: '30°',
        a60: '60°',
        a72: '72°',
        custom: 'Custom',
      },
    }),
    customAngle: f.number({
      label: 'Custom angle',
      unit: '°',
      min: 1,
      max: 89,
      default: 45,
      when: { angle: 'custom' },
    }),
    takeoff: M.mm.def('Take-off per fitting', 0, 0, 0, 5000, {
      help: 'Center of the fitting to the end of the pipe inside it.',
    }),
    spacing: M.mm.opt('Spacing to a parallel pipe', 1, 100000, {
      when: { kind: 'simple' },
      help: 'Optional. Center to center.',
    }),
  },
  outputs: {
    travel: M.mm.out('Travel, center to center', 0, { decimals: 2 }),
    cut: M.mm.out('Cut length', 0, { decimals: 2 }),
    cutText: f.text({ label: 'Cut length, rounded' }),
    run: M.mm.out('Run', 0, { decimals: 2 }),
    trueOffset: M.mm.outOpt('True offset', 0, { decimals: 2 }),
    multiplier: f.number({ label: 'Travel multiplier', decimals: 3 }),
    rollAngle: f.optional(f.number({ label: 'Roll angle from the rise', unit: '°', decimals: 1 })),
    spread: M.mm.outOpt('Spread between parallel fittings', 0, { decimals: 2 }),
  },
  compute: (i) => {
    const u = i.units;
    const deg = i.angle === 'custom' ? i.customAngle : ANGLES[i.angle];
    const t = radians(deg);
    const roll = i.kind === 'rolling' ? must(i.roll, 'roll', 'roll') : 0;
    const off = Math.hypot(i.offset, roll);
    const travel = off / Math.sin(t);
    const cut = travel - 2 * i.takeoff;
    check(
      cut > 0,
      'The fittings take up the whole travel. Use a larger offset or a shallower angle.',
      'takeoff',
    );
    return {
      travel,
      cut,
      cutText: lengthText(M.mm.si(cut, u) / 1000, u, true),
      run: off / Math.tan(t),
      trueOffset: i.kind === 'rolling' ? off : null,
      multiplier: 1 / Math.sin(t),
      rollAngle: i.kind === 'rolling' ? (Math.atan2(roll, i.offset) * 180) / Math.PI : null,
      spread: i.spacing === null ? null : i.spacing * Math.tan(t / 2),
    };
  },
  examples: [
    {
      title: '12 in offset with 45° fittings',
      inputs: { units: 'imperial', offset: 12, takeoff: 1.5, spacing: 6 },
      outputs: { travel: 16.9706, cut: 13.9706, cutText: '14″', run: 12, spread: 2.4853 },
      tolerance: 0.0001,
    },
    {
      title: 'Rolling offset, 300 up and 400 over',
      inputs: { kind: 'rolling', offset: 300, roll: 400, angle: 'a30' },
      outputs: { trueOffset: 500, travel: 1000, run: 866.0254, rollAngle: 53.1301 },
      tolerance: 0.0001,
    },
    {
      title: 'Custom 20° offset',
      inputs: { offset: 200, angle: 'custom', customAngle: 20 },
      outputs: { travel: 584.7609, run: 549.4955 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { offset: 50, takeoff: 40 }, message: 'whole travel' }],
});

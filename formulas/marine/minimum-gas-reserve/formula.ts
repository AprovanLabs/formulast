import { check, defineFormula, f } from 'formulast';
import {
  ata,
  cylinderIn,
  depthUnit,
  diveUnits,
  NOAA,
  perPressure,
  pressureUnit,
  volumeUnit,
} from '../_shared/dive';
import { us } from '../_shared/sea';

export default defineFormula({
  title: 'Minimum gas reserve',
  summary:
    'Works out the cylinder pressure at which a dive must end so two divers can ascend sharing one supply.',
  about:
    'Minimum gas, or rock bottom, covers an out-of-gas emergency at the deepest point: time to sort out the problem, a controlled ascent, a safety stop, and the last stretch to the surface, all with both divers breathing hard from one supply. Each ascent leg uses its average depth. Twice a normal breathing rate is a common allowance, and panic can push it higher. The result is rounded up to a readable gauge mark. It assumes a direct ascent in open water.',
  tags: [
    'rock bottom',
    'minimum gas',
    'gas planning',
    'reserve pressure',
    'scuba diving',
    'turn pressure',
    'out of air',
  ],
  equation:
    'gas for a phase = divers × stressed RMV × minutes × ata\nata on an ascent leg uses its average depth\nreserve = total gas ÷ cylinder volume (or × rated psi ÷ rated ft³)',
  sources: [NOAA],
  caution:
    'Not for caves, wrecks, or decompression dives. Agree on gas reserves with your team using the method you were trained in, and never plan below your agency’s minimum.',
  inputs: {
    units: diveUnits(),
    depth: f.number({
      label: 'Maximum depth',
      unit: 'm',
      min: 3,
      max: 60,
      follows: us('ft', { min: 10, max: 200 }),
    }),
    ...cylinderIn(),
    rmv: f.number({
      label: 'Stressed RMV per diver',
      unit: 'L/min',
      min: 10,
      max: 100,
      default: 30,
      follows: us('ft³/min', { min: 0.35, max: 3.5, default: 1 }),
      help: 'Often twice your normal rate.',
    }),
    divers: f.integer({ label: 'Divers sharing', min: 1, max: 4, default: 2 }),
    start: f.optional(f.number({ label: 'Starting pressure', ...pressureUnit, min: 1, max: 5000 })),
    solveTime: f.number({
      label: 'Time to solve the problem',
      unit: 'min',
      min: 0,
      max: 10,
      default: 1,
      advanced: true,
    }),
    ascent: f.number({
      label: 'Ascent rate',
      unit: 'm/min',
      min: 3,
      max: 18,
      default: 9,
      advanced: true,
      follows: us('ft/min', { min: 10, max: 60, default: 30 }),
    }),
    stopDepth: f.number({
      label: 'Safety stop depth',
      unit: 'm',
      min: 1,
      max: 10,
      default: 5,
      advanced: true,
      follows: us('ft', { min: 3, max: 30, default: 15 }),
    }),
    stopTime: f.number({
      label: 'Safety stop time',
      unit: 'min',
      min: 0,
      max: 10,
      default: 3,
      advanced: true,
    }),
  },
  outputs: {
    reserve: f.number({
      label: 'Minimum reserve',
      ...pressureUnit,
      decimals: 0,
      help: 'Rounded up to the next 5 bar or 100 psi.',
    }),
    exact: f.number({ label: 'Before rounding', ...pressureUnit, decimals: 0 }),
    total: f.number({ label: 'Gas needed', ...volumeUnit, decimals: 0 }),
    time: f.number({ label: 'Time to reach the surface', unit: 'min', decimals: 1 }),
    usable: f.optional(
      f.number({ label: 'Pressure usable above the reserve', ...pressureUnit, decimals: 0 }),
    ),
    bottom: f.optional(
      f.number({
        label: 'Time one diver can use that at depth',
        unit: 'min',
        decimals: 0,
        help: 'At the stressed rate.',
      }),
    ),
    phases: f.table({
      label: 'Phases',
      columns: {
        phase: f.text({ label: 'Phase' }),
        avg: f.number({ label: 'Average depth', ...depthUnit, decimals: 1 }),
        mins: f.number({ label: 'Time', unit: 'min', decimals: 1 }),
        gas: f.number({ label: 'Gas', ...volumeUnit, decimals: 1 }),
      },
    }),
  },
  compute: (i) => {
    const stop = i.stopTime > 0;
    check(
      !stop || i.stopDepth < i.depth,
      'The safety stop must be shallower than the maximum depth.',
      'stopDepth',
    );
    const team = i.rmv * i.divers;
    const k = perPressure(i);
    const leg = (phase: string, avg: number, mins: number) => ({
      phase,
      avg,
      mins,
      gas: team * mins * ata(avg, i.units),
    });
    const up = (phase: string, a: number, b: number) => leg(phase, (a + b) / 2, (a - b) / i.ascent);
    const phases = [leg('Solve the problem', i.depth, i.solveTime)];
    if (stop)
      phases.push(
        up('Ascend to the stop', i.depth, i.stopDepth),
        leg('Safety stop', i.stopDepth, i.stopTime),
        up('Ascend to the surface', i.stopDepth, 0),
      );
    else phases.push(up('Ascend to the surface', i.depth, 0));
    const total = phases.reduce((s, p) => s + p.gas, 0);
    const exact = total / k;
    const step = i.units === 'us' ? 100 : 5;
    const reserve = Math.ceil(exact / step - 1e-9) * step;
    if (i.start !== null)
      check(
        i.start > reserve,
        'The starting pressure doesn’t cover this reserve. Use a larger cylinder or a shallower dive.',
        'start',
      );
    const usable = i.start === null ? null : i.start - reserve;
    return {
      reserve,
      exact,
      total,
      time: phases.reduce((s, p) => s + p.mins, 0),
      usable,
      bottom: usable === null ? null : (usable * k) / (i.rmv * ata(i.depth, i.units)),
      phases,
    };
  },
  examples: [
    {
      title: '30 m on a 12 L cylinder',
      inputs: { depth: 30, start: 200 },
      outputs: { total: 1010, exact: 84.1666667, reserve: 85, usable: 115, bottom: 11.5 },
    },
    {
      title: 'Heavier breathing',
      inputs: { depth: 30, rmv: 40 },
      outputs: { total: 1346.666667, reserve: 115 },
    },
    {
      title: '100 ft on an aluminum 80',
      inputs: { units: 'us', depth: 100, cylinder: 77.4, rated: 3000, rmv: 1 },
      outputs: { total: 33.55555556, exact: 1300.602929 },
    },
    {
      title: 'No stop',
      inputs: { depth: 18, stopTime: 0, cylinder: 15 },
      outputs: { total: 396.0, reserve: 30 },
    },
  ],
});

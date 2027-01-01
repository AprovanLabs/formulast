import { check, defineFormula, f } from 'formulast';
import { unitsBy } from '../_shared/common';

const follows = unitsBy('speedUnit', { ms: 'm/s', mph: 'mph' });

export default defineFormula({
  title: 'Doppler effect',
  summary: 'Finds the frequency a listener hears when the source or the listener is moving.',
  about:
    'Sound from an approaching source is heard higher, and from a receding one lower. Enter speeds along the line joining source and listener: positive when closing the gap, negative when opening it. The air is assumed still and both speeds must stay below the speed of sound. Light follows a different, relativistic rule.',
  tags: [
    'doppler effect',
    'doppler shift',
    'pitch',
    'siren',
    'frequency',
    'sound',
    'waves',
    'how does pitch shift',
  ],
  equation: 'f′ = f·(c + v listener) ÷ (c − v source)',
  inputs: {
    frequency: f.number({ label: 'Emitted frequency', unit: 'Hz', min: 0.001, max: 1e12 }),
    sourceSpeed: f.number({
      label: 'Source speed toward listener',
      unit: 'km/h',
      follows,
      min: -10000,
      max: 10000,
      help: 'Negative when moving away.',
    }),
    listenerSpeed: f.number({
      label: 'Listener speed toward source',
      unit: 'km/h',
      follows,
      min: -10000,
      max: 10000,
      default: 0,
      help: 'Negative when moving away.',
    }),
    speedUnit: f.choice({
      label: 'Speed unit',
      default: 'kmh',
      options: { kmh: 'km/h', ms: 'm/s', mph: 'mph' },
    }),
    soundSpeed: f.number({
      label: 'Speed of sound',
      unit: 'm/s',
      min: 100,
      max: 20000,
      default: 343,
      advanced: true,
    }),
  },
  outputs: {
    heard: f.number({ label: 'Heard frequency', unit: 'Hz', decimals: 1 }),
    shift: f.number({ label: 'Shift', unit: 'Hz', decimals: 1 }),
    shiftShare: f.percent({ label: 'Shift as a share', decimals: 2 }),
    semitones: f.number({ label: 'Shift in semitones', decimals: 2 }),
    after: f.optional(
      f.number({ label: 'Frequency once they have passed', unit: 'Hz', decimals: 1 }),
    ),
  },
  compute: ({ frequency, sourceSpeed, listenerSpeed, speedUnit, soundSpeed: c }) => {
    const k = { kmh: 1 / 3.6, ms: 1, mph: 0.44704 }[speedUnit];
    const vs = sourceSpeed * k;
    const vl = listenerSpeed * k;
    check(Math.abs(vs) < c, 'The source must move slower than sound.', 'sourceSpeed');
    check(Math.abs(vl) < c, 'The listener must move slower than sound.', 'listenerSpeed');
    const heard = (frequency * (c + vl)) / (c - vs);
    return {
      heard,
      shift: heard - frequency,
      shiftShare: (heard / frequency - 1) * 100,
      semitones: 12 * Math.log2(heard / frequency),
      after: vs + vl > 0 ? (frequency * (c - vl)) / (c + vs) : null,
    };
  },
  examples: [
    {
      title: 'Siren approaching at 90 km/h',
      inputs: { frequency: 500, sourceSpeed: 90 },
      outputs: { heard: 539.308, after: 466.033 },
      tolerance: 0.001,
    },
    {
      title: 'Both closing in',
      inputs: { frequency: 700, sourceSpeed: 20, listenerSpeed: 10, speedUnit: 'ms' },
      outputs: { heard: 765.015 },
      tolerance: 0.001,
    },
    {
      title: 'Listener moving away',
      inputs: {
        frequency: 1000,
        sourceSpeed: 0,
        listenerSpeed: -20,
        speedUnit: 'ms',
        soundSpeed: 340,
      },
      outputs: { heard: 941.176, after: null },
      tolerance: 0.001,
    },
    {
      title: 'Siren approaching at 60 mph',
      inputs: { frequency: 500, sourceSpeed: 60, speedUnit: 'mph' },
      outputs: { heard: 542.417 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { frequency: 500, sourceSpeed: 400, speedUnit: 'ms' }, message: 'slower than sound' },
  ],
});

import { check, defineFormula, f } from 'formulast';
import { need } from '../_shared/sea';

// Meters per speed unit per hour.
const M = { mph: 1609.344, kt: 1852, kmh: 1000 };
const follow = { speedUnit: { kt: { unit: 'kt' }, kmh: { unit: 'km/h' } } };

export default defineFormula({
  title: 'Propeller slip',
  summary:
    'Finds apparent propeller slip from pitch, rpm, and speed, or the pitch needed to reach a target speed.',
  about:
    'A propeller advances less than its pitch on each turn. Apparent slip compares the boat’s actual speed with the speed a screw of that pitch would make in a solid. Planing boats often run around 10 to 20 percent, and displacement boats much higher. Use it to compare propellers on the same boat or to spot a worn or damaged one. Negative slip points to a wrong reading, a following current, or a cupped propeller whose effective pitch is larger than marked. The pitch estimate assumes slip stays the same.',
  tags: [
    'prop slip',
    'prop pitch',
    'outboard',
    'boat propeller',
    'gear ratio',
    'what pitch prop do i need',
    'theoretical speed',
  ],
  equation:
    'propeller rpm = engine rpm ÷ gear ratio\ntheoretical speed = pitch × propeller rpm\nslip = 1 − actual speed ÷ theoretical speed\npitch needed = target speed ÷ (propeller rpm × (1 − slip))',
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'slip',
      options: { slip: 'Slip from measured speed', pitch: 'Pitch for a target speed' },
    }),
    rpm: f.number({ label: 'Engine speed', unit: 'rpm', min: 100, max: 15000 }),
    gear: f.number({
      label: 'Gear ratio',
      unit: ':1',
      min: 0.5,
      max: 10,
      default: 2,
      help: 'Engine turns per propeller turn. Enter 1.86 for 1.86:1.',
    }),
    speedUnit: f.choice({
      label: 'Speed unit',
      default: 'mph',
      options: { mph: 'mph', kt: 'Knots', kmh: 'km/h' },
    }),
    speed: f.number({ label: 'Boat speed', unit: 'mph', min: 0.5, max: 250, follows: follow }),
    pitch: f.optional(
      f.number({ label: 'Propeller pitch', unit: 'in', min: 2, max: 200, when: { find: 'slip' } }),
    ),
    slip: f.percent({
      label: 'Expected slip',
      min: 0,
      max: 80,
      default: 12,
      when: { find: 'pitch' },
    }),
  },
  outputs: {
    slipFound: f.optional(f.percent({ label: 'Apparent slip', decimals: 1 })),
    pitchNeeded: f.optional(f.number({ label: 'Pitch needed', unit: 'in', decimals: 1 })),
    theoretical: f.number({
      label: 'Theoretical speed',
      unit: 'mph',
      decimals: 1,
      follows: follow,
    }),
    lost: f.number({ label: 'Speed lost to slip', unit: 'mph', decimals: 1, follows: follow }),
    propRpm: f.number({ label: 'Propeller speed', unit: 'rpm', decimals: 0 }),
  },
  compute: (i) => {
    const propRpm = i.rpm / i.gear;
    // Speed per inch of pitch.
    const k = (propRpm * 60 * 0.0254) / M[i.speedUnit];
    if (i.find === 'pitch') {
      const theoretical = i.speed / (1 - i.slip / 100);
      return {
        slipFound: null,
        pitchNeeded: theoretical / k,
        theoretical,
        lost: theoretical - i.speed,
        propRpm,
      };
    }
    const theoretical = need(i.pitch, 'pitch', 'the propeller pitch') * k;
    check(
      i.speed < 2 * theoretical,
      'The boat speed is over twice the theoretical speed. Check the pitch, rpm, and gear ratio.',
      'speed',
    );
    return {
      slipFound: (1 - i.speed / theoretical) * 100,
      pitchNeeded: null,
      theoretical,
      lost: theoretical - i.speed,
      propRpm,
    };
  },
  examples: [
    {
      title: 'Outboard at wide-open throttle',
      inputs: { rpm: 5800, gear: 2, pitch: 19, speed: 45 },
      outputs: { theoretical: 52.1780303, slipFound: 13.75680581, propRpm: 2900 },
    },
    {
      title: 'Trawler in knots',
      inputs: { rpm: 2400, gear: 2.5, pitch: 16, speed: 8, speedUnit: 'kt' },
      outputs: { theoretical: 12.63965443, slipFound: 36.70713036 },
    },
    {
      title: 'Pitch for 50 mph',
      inputs: { find: 'pitch', rpm: 6000, gear: 2, speed: 50, slip: 10 },
      outputs: { pitchNeeded: 19.55555556 },
    },
    {
      title: 'Metric speed',
      inputs: { rpm: 4000, gear: 2, pitch: 15, speed: 40, speedUnit: 'kmh' },
      outputs: { theoretical: 45.72, slipFound: 12.51093613 },
    },
  ],
});

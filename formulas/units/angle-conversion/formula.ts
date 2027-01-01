import { defineFormula, f, round } from 'formulast';
import { allUnits, everyUnit, NIST, unitInputs, unitOutputs } from '../_shared/convert';

// Size in degrees.
const UNITS = {
  deg: ['Degrees', '°', 1],
  rad: ['Radians', 'rad', 180 / Math.PI],
  mrad: ['Milliradians', 'mrad', 0.18 / Math.PI],
  grad: ['Gradians', 'gon', 0.9],
  turn: ['Turns', 'turn', 360],
  arcmin: ['Arcminutes', '′', 1 / 60],
  arcsec: ['Arcseconds', '″', 1 / 3600],
  mil: ['NATO mils', 'mil', 360 / 6400],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Angle converter',
  summary:
    'Converts an angle between degrees, radians, gradians, turns, arcminutes, and arcseconds.',
  about:
    'A full turn is 360 degrees, 2π radians, 400 gradians, or 6,400 NATO mils. The result also gives the angle in degrees, minutes, and seconds, the form used on maps and in surveying, and the matching direction within a single turn.',
  tags: [
    'angle',
    'degrees to radians',
    'radians to degrees',
    'gradian',
    'gon',
    'arcminute',
    'arcsecond',
    'dms',
    'rotation',
    'how many degrees in a radian',
  ],
  equation: 'radians = degrees × π ÷ 180\n1 turn = 360° = 2π rad = 400 gon\n1° = 60′ = 3,600″',
  sources: [NIST],
  inputs: unitInputs<U>(UNITS, 'Angle', -1e9, 1e9),
  outputs: {
    ...unitOutputs,
    dms: f.text({ label: 'Degrees, minutes, seconds' }),
    normalized: f.number({
      label: 'Within one turn',
      unit: '°',
      decimals: 4,
      help: 'The same direction, from 0 up to 360 degrees.',
    }),
    all: allUnits,
  },
  compute: ({ value, from, to }) => {
    const deg = value * UNITS[from][2];
    const into = (u: U) => deg / UNITS[u][2];
    const hundredths = Math.round(Math.abs(deg) * 360000);
    const d = Math.floor(hundredths / 360000);
    const m = Math.floor((hundredths % 360000) / 6000);
    const s = (hundredths % 6000) / 100;
    const wrapped = ((deg % 360) + 360) % 360;
    return {
      result: into(to),
      unit: UNITS[to][1],
      dms: `${deg < 0 && hundredths ? '-' : ''}${d}° ${m}′ ${round(s, 2)}″`,
      normalized: wrapped >= 360 ? 0 : wrapped,
      all: everyUnit<U>(UNITS, into),
    };
  },
  examples: [
    {
      title: 'A right angle in radians',
      inputs: { value: 90, from: 'deg', to: 'rad' },
      outputs: { result: 1.5707963, dms: '90° 0′ 0″' },
    },
    {
      title: 'One radian in degrees',
      inputs: { value: 1, from: 'rad', to: 'deg' },
      outputs: { result: 57.2957795, dms: '57° 17′ 44.81″' },
    },
    {
      title: 'Gradians to degrees',
      inputs: { value: 100, from: 'grad', to: 'deg' },
      outputs: { result: 90 },
    },
    {
      title: 'A negative map coordinate',
      inputs: { value: -33.8688, from: 'deg', to: 'arcmin' },
      outputs: { result: -2032.128, dms: '-33° 52′ 7.68″', normalized: 326.1312 },
    },
    {
      title: 'NATO mils to degrees',
      inputs: { value: 1600, from: 'mil', to: 'deg' },
      outputs: { result: 90 },
    },
  ],
});

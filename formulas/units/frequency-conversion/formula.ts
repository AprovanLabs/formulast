import { defineFormula } from 'formulast';
import { allUnits, everyUnit, NIST, unitInputs, unitOutputs } from '../_shared/convert';

// [name, symbol, factor, is a period]
const UNITS = {
  hz: ['Hertz', 'Hz', 1, false],
  khz: ['Kilohertz', 'kHz', 1e3, false],
  mhz: ['Megahertz', 'MHz', 1e6, false],
  ghz: ['Gigahertz', 'GHz', 1e9, false],
  thz: ['Terahertz', 'THz', 1e12, false],
  millihz: ['Millihertz', 'mHz', 1e-3, false],
  rpm: ['Revolutions per minute', 'rpm', 1 / 60, false],
  rps: ['Revolutions per second', 'rps', 1, false],
  bpm: ['Beats or cycles per minute', 'bpm', 1 / 60, false],
  cph: ['Cycles per hour', 'cycles/h', 1 / 3600, false],
  rads: ['Radians per second', 'rad/s', 1 / (2 * Math.PI), false],
  degs: ['Degrees per second', '°/s', 1 / 360, false],
  s: ['Period in seconds', 's', 1, true],
  ms: ['Period in milliseconds', 'ms', 1e-3, true],
  us: ['Period in microseconds', 'µs', 1e-6, true],
  ns: ['Period in nanoseconds', 'ns', 1e-9, true],
  min: ['Period in minutes', 'min', 60, true],
  h: ['Period in hours', 'h', 3600, true],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Frequency conversion',
  summary: 'Converts among hertz, rpm, radians per second, and the period of one cycle.',
  about:
    'Frequency counts cycles per unit of time, and the period is how long one cycle lasts, so each is the reciprocal of the other. One revolution or cycle equals 2π radians, which links hertz and rpm to angular frequency in radians per second. Beats per minute and cycles per minute are treated the same as rpm. The value must be above zero.',
  tags: [
    'frequency',
    'rpm to hz',
    'hz to rpm',
    'rad/s to rpm',
    'frequency to period',
    'period to frequency',
    'angular frequency',
    'khz to mhz',
    'bpm',
    'what is the period of 60 hz',
  ],
  equation: 'period = 1 ÷ frequency\nrpm = 60 × Hz\nrad/s = 2π × Hz',
  sources: [NIST],
  inputs: unitInputs<U>(UNITS, 'Frequency or period', 1e-15, 1e18),
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to }) => {
    const [, , k, period] = UNITS[from];
    const hz = period ? 1 / (value * k) : value * k;
    const into = (u: U) =>
      u === from ? value : UNITS[u][3] ? 1 / hz / UNITS[u][2] : hz / UNITS[u][2];
    return { result: into(to), unit: UNITS[to][1], all: everyUnit<U>(UNITS, into) };
  },
  examples: [
    {
      title: 'Motor speed in hertz',
      inputs: { value: 3000, from: 'rpm', to: 'hz' },
      outputs: { result: 50 },
    },
    {
      title: 'One rpm in rad/s',
      inputs: { value: 1, from: 'rpm', to: 'rads' },
      outputs: { result: 0.1047198 },
      tolerance: 0.0000001,
    },
    {
      title: 'Period of 60 Hz mains',
      inputs: { value: 60, from: 'hz', to: 'ms' },
      outputs: { result: 16.666667 },
      tolerance: 0.000001,
    },
    {
      title: 'A 20 ms period',
      inputs: { value: 20, from: 'ms', to: 'hz' },
      outputs: { result: 50 },
    },
    {
      title: 'Angular frequency to rpm',
      inputs: { value: 314.159265, from: 'rads', to: 'rpm' },
      outputs: { result: 3000 },
    },
    {
      title: 'Clock period at 2 GHz',
      inputs: { value: 2, from: 'ghz', to: 'ns' },
      outputs: { result: 0.5 },
    },
  ],
});

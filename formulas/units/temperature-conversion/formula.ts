import { check, defineFormula, f } from 'formulast';
import { allUnits, everyUnit, NIST, unitInputs, unitOutputs } from '../_shared/convert';

// [name, symbol, degrees per kelvin, reading at 0 K]
const SCALES = {
  c: ['Celsius', '°C', 1, -273.15],
  f: ['Fahrenheit', '°F', 1.8, -459.67],
  k: ['Kelvin', 'K', 1, 0],
  r: ['Rankine', '°R', 1.8, 0],
} as const;
type Scale = keyof typeof SCALES;

export default defineFormula({
  title: 'Temperature converter',
  summary:
    'Converts a temperature, or a change in temperature, between Celsius, Fahrenheit, and kelvin.',
  about:
    'Converts thermometer readings between the Celsius, Fahrenheit, kelvin, and Rankine scales. To convert a rise or fall, such as “warm it by 10 °C”, choose a temperature difference. Differences use only the size of each degree, so 10 °C of warming is 18 °F. Readings below absolute zero are refused.',
  tags: [
    'temperature',
    'celsius to fahrenheit',
    'fahrenheit to celsius',
    'kelvin',
    'rankine',
    'degrees',
    'centigrade',
    'weather',
    'oven',
    'what is this in celsius',
  ],
  equation:
    '°F = °C × 1.8 + 32\nK = °C + 273.15\n°R = K × 1.8\ndifference in °F = difference in °C × 1.8',
  sources: [NIST],
  inputs: {
    ...unitInputs<Scale>(SCALES, 'Temperature', -1e9, 1e12),
    value: f.number({
      label: 'Temperature',
      min: -1e9,
      max: 1e12,
      follows: { kind: { difference: { label: 'Temperature difference' } } },
    }),
    kind: f.choice({
      label: 'This value is',
      default: 'reading',
      options: { reading: 'A temperature', difference: 'A temperature difference' },
    }),
  },
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to, kind }) => {
    const zero = (s: Scale) => (kind === 'reading' ? SCALES[s][3] : 0);
    const kelvin = (value - zero(from)) / SCALES[from][2];
    check(
      kind === 'difference' || kelvin > -1e-9,
      'That is below absolute zero. Enter a higher temperature.',
      'value',
    );
    const into = (s: Scale) =>
      s === from
        ? value
        : Math.max(kind === 'reading' ? 0 : -Infinity, kelvin) * SCALES[s][2] + zero(s);
    return { result: into(to), unit: SCALES[to][1], all: everyUnit<Scale>(SCALES, into) };
  },
  examples: [
    {
      title: 'Room temperature in Fahrenheit',
      inputs: { value: 21, from: 'c', to: 'f' },
      outputs: { result: 69.8 },
    },
    {
      title: 'Body temperature in Celsius',
      inputs: { value: 98.6, from: 'f', to: 'c' },
      outputs: { result: 37 },
    },
    {
      title: 'Where the scales meet',
      inputs: { value: -40, from: 'f', to: 'c' },
      outputs: { result: -40 },
    },
    {
      title: 'Absolute zero in Fahrenheit',
      inputs: { value: 0, from: 'k', to: 'f' },
      outputs: { result: -459.67 },
    },
    {
      title: 'Freezing water in Rankine',
      inputs: { value: 32, from: 'f', to: 'r' },
      outputs: { result: 491.67 },
    },
    {
      title: 'A 10-degree rise',
      inputs: { value: 10, from: 'c', to: 'f', kind: 'difference' },
      outputs: { result: 18 },
    },
  ],
  refusals: [{ inputs: { value: -300, from: 'c', to: 'k' }, message: 'absolute zero' }],
});

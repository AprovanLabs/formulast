import { check, defineFormula, f } from 'formulast';

const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2, 10];
const RATINGS = [0.125, 0.25, 0.5, 1, 2, 3, 5, 10, 25, 50, 100];

export default defineFormula({
  title: 'LED series resistor',
  summary: 'Picks the resistor that limits current through one or more LEDs in series.',
  about:
    'An LED needs a resistor to keep its current in check. The exact resistance is rounded up to the next standard E12 value, so the current stays at or below your target. The suggested power rating is at least twice what the resistor dissipates. Typical forward voltages are about 2 V for red and 3 V for blue or white.',
  tags: ['led', 'resistor', 'current limiting', 'e12', 'circuit', "ohm's law"],
  equation: 'R = (supply voltage − n × forward voltage) ÷ current\nP = current² × R',
  inputs: {
    supply: f.number({ label: 'Supply voltage', unit: 'V', min: 0.1, max: 1000 }),
    forward: f.number({ label: 'LED forward voltage', unit: 'V', min: 0.1, max: 100, step: 0.1 }),
    current: f.number({ label: 'Target current', unit: 'mA', min: 0.1, max: 10000 }),
    count: f.integer({ label: 'LEDs in series', min: 1, max: 100, default: 1 }),
  },
  outputs: {
    standard: f.number({ label: 'Standard resistor', unit: 'Ω' }),
    exact: f.number({ label: 'Exact resistance', unit: 'Ω', decimals: 1 }),
    actual: f.number({ label: 'Actual current', unit: 'mA', decimals: 1 }),
    power: f.number({ label: 'Resistor dissipation', unit: 'W', decimals: 3 }),
    rating: f.text({ label: 'Suggested rating' }),
  },
  compute: ({ supply, forward, current, count }) => {
    const drop = supply - forward * count;
    check(
      drop > 1e-9,
      'The supply voltage must be higher than the LEDs’ combined forward voltage.',
      'supply',
    );
    const exact = drop / (current / 1000);
    const decade = 10 ** Math.floor(Math.log10(exact));
    const standard = Number(
      (E12.find((e) => e * decade >= exact * (1 - 1e-9))! * decade).toPrecision(3),
    );
    const amps = drop / standard;
    const power = amps * drop;
    const r = RATINGS.find((x) => x >= power * 2);
    return {
      standard,
      exact,
      actual: amps * 1000,
      power,
      rating: r
        ? `${r === 0.125 ? '1/8' : r === 0.25 ? '1/4' : r === 0.5 ? '1/2' : r} W or more`
        : 'Over 100 W: use a constant-current driver',
    };
  },
  examples: [
    {
      title: 'Red LED on 5 V',
      inputs: { supply: 5, forward: 2, current: 20 },
      outputs: { exact: 150, standard: 150, actual: 20, power: 0.06, rating: '1/8 W or more' },
    },
    {
      title: 'Three white LEDs on 12 V',
      inputs: { supply: 12, forward: 3.2, current: 20, count: 3 },
      outputs: { exact: 120, standard: 120 },
    },
    {
      title: 'Rounded up',
      inputs: { supply: 9, forward: 2, current: 15 },
      outputs: { standard: 470 },
    },
  ],
  refusals: [{ inputs: { supply: 3, forward: 3.2, current: 20 }, message: 'higher' }],
});

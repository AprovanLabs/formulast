import { defineFormula, f } from 'formulast';

const energy = (m: number) => 10 ** (1.5 * m + 4.8);
const CLASSES: [number, string][] = [
  [2, 'Micro'],
  [4, 'Minor'],
  [5, 'Light'],
  [6, 'Moderate'],
  [7, 'Strong'],
  [8, 'Major'],
];
const size = (m: number) => CLASSES.find(([top]) => m < top)?.[1] ?? 'Great';

export default defineFormula({
  title: 'Earthquake magnitude and energy',
  summary: 'Compares two earthquake magnitudes by shaking amplitude and energy released.',
  about:
    'Each whole step in magnitude means ten times the wave amplitude on a seismogram and about 32 times the energy. The absolute energy comes from the Gutenberg–Richter relation and is an approximation, since quakes of equal magnitude can radiate different amounts. Damage also depends on depth, distance, soil, and construction.',
  tags: [
    'earthquake',
    'magnitude',
    'richter scale',
    'moment magnitude',
    'seismic energy',
    'seismology',
    'gutenberg-richter',
    'how much stronger',
  ],
  equation:
    'amplitude ratio = 10^(M₁ − M₂)\nenergy ratio = 10^(1.5·(M₁ − M₂))\nlog₁₀ E (J) = 1.5·M + 4.8',
  sources: [
    {
      title: 'USGS, How much bigger is one earthquake than another?',
      url: 'https://earthquake.usgs.gov/education/how_much_bigger.php',
    },
    {
      title:
        'B. Gutenberg and C. F. Richter, Magnitude and energy of earthquakes, Annali di Geofisica 9 (1956)',
    },
  ],
  inputs: {
    magnitude: f.number({ label: 'Magnitude', min: -2, max: 10, step: 0.1 }),
    compare: f.number({
      label: 'Compared with magnitude',
      min: -2,
      max: 10,
      step: 0.1,
      default: 5,
    }),
  },
  outputs: {
    energyRatio: f.number({ label: 'Energy ratio', unit: '×' }),
    amplitudeRatio: f.number({ label: 'Wave amplitude ratio', unit: '×' }),
    summaryText: f.text({ label: 'In words' }),
    sizeClass: f.text({ label: 'Class' }),
    joules: f.number({ label: 'Energy released', unit: 'J' }),
    kwh: f.number({ label: 'Energy in kilowatt-hours', unit: 'kWh' }),
    otherJoules: f.number({ label: 'Energy of the comparison quake', unit: 'J' }),
  },
  compute: ({ magnitude: a, compare: b }) => {
    const d = a - b;
    const energyRatio = 10 ** (1.5 * d);
    const big = d >= 0 ? energyRatio : 1 / energyRatio;
    const n =
      big >= 100
        ? String(Math.round(big)).replace(/\B(?=(\d{3})+$)/g, ',')
        : String(Number(big.toPrecision(3)));
    return {
      energyRatio,
      amplitudeRatio: 10 ** d,
      summaryText:
        d === 0
          ? 'Both release the same energy.'
          : d > 0
            ? `M${a} releases about ${n} times the energy of M${b}.`
            : `M${a} releases about 1/${n} of the energy of M${b}.`,
      sizeClass: size(a),
      joules: energy(a),
      kwh: energy(a) / 3.6e6,
      otherJoules: energy(b),
    };
  },
  examples: [
    {
      title: 'Magnitude 7 against 5',
      inputs: { magnitude: 7, compare: 5 },
      outputs: {
        energyRatio: 1000,
        amplitudeRatio: 100,
        sizeClass: 'Major',
        summaryText: 'M7 releases about 1,000 times the energy of M5.',
      },
    },
    {
      title: 'USGS example: 8.7 against 5.8',
      inputs: { magnitude: 8.7, compare: 5.8 },
      outputs: { amplitudeRatio: 794.33, energyRatio: 22387.2 },
      tolerance: 0.1,
    },
    {
      title: 'One step apart',
      inputs: { magnitude: 4, compare: 3 },
      outputs: { energyRatio: 31.6228, amplitudeRatio: 10, kwh: 17526.6 },
      tolerance: 0.1,
    },
  ],
});

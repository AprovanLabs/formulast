import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Serial dilution',
  summary:
    'Plans a series of stepwise dilutions, with the volumes to transfer and each resulting concentration.',
  about:
    'In a serial dilution, a fixed portion moves from each tube into the next, where it mixes with diluent. Every tube is made up to the same working volume, so all but the last end with less after the onward transfer. Concentrations and volumes can be in any consistent units. Small pipetting errors build up along the series.',
  tags: [
    'serial dilution',
    'dilution series',
    'dilution factor',
    'standard curve',
    'dilution',
    'concentration',
    'solution',
    'how to set up dilutions',
  ],
  equation: 'transfer = V ÷ factor\ndiluent = V − transfer\nCₖ = C₀ ÷ factorᵏ',
  inputs: {
    start: f.number({ label: 'Starting concentration', min: 1e-12, max: 1e12 }),
    factor: f.number({
      label: 'Dilution factor per step',
      min: 1.1,
      max: 1000,
      default: 10,
      help: '10 means each tube is ten times weaker.',
    }),
    count: f.integer({ label: 'Number of steps', min: 1, max: 30, default: 5 }),
    volume: f.number({
      label: 'Volume made in each tube',
      unit: 'mL',
      min: 1e-4,
      max: 1e6,
      default: 10,
    }),
  },
  outputs: {
    last: f.number({ label: 'Final concentration' }),
    transfer: f.number({ label: 'Transfer at each step', unit: 'mL' }),
    diluent: f.number({ label: 'Diluent in each tube', unit: 'mL' }),
    totalDiluent: f.number({ label: 'Total diluent', unit: 'mL' }),
    overall: f.number({ label: 'Overall dilution factor', unit: '×' }),
    remaining: f.number({ label: 'Left in each tube but the last', unit: 'mL' }),
    series: f.table({
      label: 'Series',
      columns: {
        tube: f.integer({ label: 'Tube' }),
        dilution: f.number({ label: 'Dilution factor' }),
        concentration: f.number({ label: 'Concentration' }),
      },
    }),
  },
  compute: ({ start, factor, count, volume }) => {
    const overall = factor ** count;
    check(
      overall <= 1e30,
      'That series goes beyond any measurable dilution. Use fewer or smaller steps.',
      'count',
    );
    const transfer = volume / factor;
    const diluent = volume - transfer;
    return {
      last: start / overall,
      transfer,
      diluent,
      totalDiluent: diluent * count,
      overall,
      remaining: diluent,
      series: Array.from({ length: count }, (_, i) => ({
        tube: i + 1,
        dilution: factor ** (i + 1),
        concentration: start / factor ** (i + 1),
      })),
    };
  },
  examples: [
    {
      title: 'Tenfold series of a sugar solution',
      inputs: { start: 1000, factor: 10, count: 5, volume: 10 },
      outputs: { last: 0.01, transfer: 1, diluent: 9, totalDiluent: 45, overall: 100000 },
    },
    {
      title: 'Twofold series',
      inputs: { start: 80, factor: 2, count: 3, volume: 2 },
      outputs: {
        last: 10,
        transfer: 1,
        series: [{ concentration: 40 }, { concentration: 20 }, { concentration: 10 }],
      },
    },
  ],
});

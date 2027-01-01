import { check, defineFormula, f, steps } from 'formulast';
import { R } from '../_shared/chem';

export default defineFormula({
  title: 'Arrhenius equation',
  summary: 'Relates reaction rate, temperature, and activation energy with the Arrhenius equation.',
  about:
    'Most reactions speed up when heated, by an amount set by their activation energy. Give the starting temperature and two of the final temperature, the activation energy, and the factor by which the rate changes. The two-point form assumes the activation energy and mechanism stay the same across the range. Add a known rate constant to scale it.',
  tags: [
    'arrhenius',
    'activation energy',
    'rate constant',
    'reaction rate',
    'kinetics',
    'q10',
    'temperature dependence',
    'how much faster when warmer',
  ],
  equation: 'k = A·exp(−Ea ÷ (R·T))\nln(k₂ ÷ k₁) = (Ea ÷ R)·(1/T₁ − 1/T₂)',
  headline: 'solved',
  solve: { inputs: ['temp2', 'activation', 'ratio'], count: 2 },
  inputs: {
    temp1: f.number({ label: 'Starting temperature', unit: '°C', min: -200, max: 3000 }),
    temp2: f.optional(f.number({ label: 'New temperature', unit: '°C', min: -200, max: 3000 })),
    activation: f.optional(
      f.number({ label: 'Activation energy', unit: 'kJ/mol', min: 0.1, max: 1000 }),
    ),
    ratio: f.optional(
      f.number({
        label: 'Rate change factor',
        unit: '×',
        min: 1e-12,
        max: 1e12,
        help: '2 means twice as fast.',
      }),
    ),
    rate1: f.optional(
      f.number({
        label: 'Rate constant at the start',
        min: 1e-30,
        max: 1e30,
        advanced: true,
        help: 'In any unit.',
      }),
    ),
  },
  outputs: {
    factor: f.number({ label: 'Rate change factor', unit: '×' }),
    ea: f.number({ label: 'Activation energy', unit: 'kJ/mol' }),
    t2: f.number({ label: 'New temperature', unit: '°C', decimals: 2 }),
    q10: f.number({ label: 'Factor per 10 °C rise (Q10)', unit: '×' }),
    rate2: f.optional(f.number({ label: 'Rate constant at new temperature' })),
    solved: f.text({ label: 'Solved for' }),
    curve: f.table({
      label: 'Relative rate by temperature',
      columns: {
        t: f.number({ label: 'Temperature', unit: '°C', decimals: 1 }),
        rate: f.number({ label: 'Relative rate' }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['rate'], title: 'Rate relative to the start' },
  compute: ({ temp1, temp2, activation, ratio, rate1 }) => {
    check(
      [temp2, activation, ratio].filter((x) => x === null).length === 1,
      'Fill in two of new temperature, activation energy, and rate change.',
    );
    const T1 = temp1 + 273.15;
    let T2 = (temp2 ?? 0) + 273.15;
    let E = (activation ?? 0) * 1000;
    let q = ratio ?? 1;
    let solved = 'factor';
    if (ratio === null) q = Math.exp((E / R) * (1 / T1 - 1 / T2));
    else if (activation === null) {
      check(T1 !== T2, 'The two temperatures must differ.', 'temp2');
      E = (R * Math.log(q)) / (1 / T1 - 1 / T2);
      check(E > 0, 'The rate must rise with temperature for this equation to apply.', 'ratio');
      solved = 'ea';
    } else {
      const inv = 1 / T1 - (R * Math.log(q)) / E;
      check(
        inv > 1e-5,
        'No reachable temperature gives that change with this activation energy.',
        'ratio',
      );
      [T2, solved] = [1 / inv, 't2'];
    }
    check(q > 1e-100 && q < 1e100, 'That change in rate is implausibly large. Check the inputs.');
    const rel = (T: number) => Math.exp(Math.min(600, (E / R) * (1 / T1 - 1 / T)));
    const lo = Math.min(T1, T2);
    const hi = Math.max(T1, T2, lo + 10);
    return {
      factor: q,
      ea: E / 1000,
      t2: T2 - 273.15,
      q10: rel(T1 + 10),
      rate2: rate1 === null ? null : rate1 * q,
      solved,
      curve: steps(lo, hi, 21).map((T) => ({ t: T - 273.15, rate: rel(T) })),
    };
  },
  examples: [
    {
      title: 'Warming by 10 °C',
      inputs: { temp1: 26.85, temp2: 36.85, activation: 50 },
      outputs: { factor: 1.909088, q10: 1.909088 },
    },
    {
      title: 'Rate doubles over 10 °C',
      inputs: { temp1: 26.85, temp2: 36.85, ratio: 2, rate1: 0.05 },
      outputs: { ea: 53.59726, rate2: 0.1 },
    },
    {
      title: 'Temperature for a tenfold speedup',
      inputs: { temp1: 26.85, activation: 80, ratio: 10 },
      outputs: { t2: 50.05371 },
      tolerance: 0.00001,
    },
  ],
  refusals: [{ inputs: { temp1: 20, temp2: 30, ratio: 0.5 }, message: 'rise with temperature' }],
});

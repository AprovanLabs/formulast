import { defineFormula, f } from 'formulast';

// kg per weight unit, m² per area unit, loading unit, and loading units per kg/m².
const LB = 0.45359237;
const FT2 = 0.09290304;
const OZ = LB / 16;
const SETS = {
  modelUs: { w: OZ, a: FT2 / 144, out: FT2 / OZ, units: ['oz', 'in²', 'oz/ft²'] },
  modelMetric: { w: 0.001, a: 0.01, out: 10, units: ['g', 'dm²', 'g/dm²'] },
  fullUs: { w: LB, a: FT2, out: FT2 / LB, units: ['lb', 'ft²', 'lb/ft²'] },
  fullMetric: { w: 1, a: 1, out: 1, units: ['kg', 'm²', 'kg/m²'] },
};
const follow = (n: number) => ({
  scale: Object.fromEntries(
    Object.entries(SETS)
      .filter(([k]) => k !== 'modelUs')
      .map(([k, s]) => [k, { unit: s.units[n] }]),
  ),
});
const TYPICAL: [number, string][] = [
  [4, 'gliders'],
  [6, 'trainers'],
  [9, 'sport aerobatic models'],
  [11, 'pattern models'],
  [12, 'racers'],
  [17.5, 'full-scale airplanes'],
];

export default defineFormula({
  title: 'Wing loading',
  summary:
    'Finds the weight each unit of wing area carries, and the cube loading used to compare models.',
  about:
    'Wing loading hints at how fast an aircraft must fly and how firmly it rides through bumps. Plain loading grows with size, so modelers also use wing cube loading, which divides ounces by square feet of wing raised to the 1.5 power and stays comparable across sizes. Reynolds’ averages put gliders near 4, trainers near 6, sport models near 9, racers near 12, and full-scale airplanes at 15 to 20. Individual designs vary widely around those. The closest average is shown for models only.',
  tags: [
    'wing cube loading',
    'wcl',
    'rc plane',
    'model aircraft',
    'wing area',
    'what is my wing loading',
  ],
  equation: 'wing loading = weight ÷ wing area\nwing cube loading = weight (oz) ÷ area (ft²)^1.5',
  sources: [
    {
      title: 'Francis Reynolds, wing cube loading, Model Builder (1989)',
      url: 'https://theampeer.org/CWL/reynolds.htm',
    },
  ],
  inputs: {
    scale: f.choice({
      label: 'Units',
      default: 'modelUs',
      options: {
        modelUs: 'Model: oz, in²',
        modelMetric: 'Model: g, dm²',
        fullUs: 'Full size: lb, ft²',
        fullMetric: 'Full size: kg, m²',
      },
    }),
    weight: f.number({
      label: 'Flying weight',
      unit: 'oz',
      min: 0.1,
      max: 1e7,
      follows: follow(0),
    }),
    area: f.number({ label: 'Wing area', unit: 'in²', min: 0.1, max: 1e6, follows: follow(1) }),
  },
  outputs: {
    loading: f.number({ label: 'Wing loading', unit: 'oz/ft²', decimals: 2, follows: follow(2) }),
    cube: f.number({ label: 'Wing cube loading', decimals: 2 }),
    typical: f.optional(f.text({ label: 'Closest typical model average' })),
    metric: f.number({ label: 'Wing loading in kg/m²', unit: 'kg/m²', decimals: 2 }),
  },
  compute: ({ scale, weight, area }) => {
    const s = SETS[scale];
    const kg = weight * s.w;
    const m2 = area * s.a;
    const cube = kg / OZ / (m2 / FT2) ** 1.5;
    const [v, name] = TYPICAL.reduce((a, b) =>
      Math.abs(b[0] - cube) < Math.abs(a[0] - cube) ? b : a,
    );
    return {
      loading: (kg / m2) * s.out,
      cube,
      typical: scale.startsWith('full')
        ? null
        : `${name[0].toUpperCase()}${name.slice(1)} (about ${v === 17.5 ? '15–20' : v})`,
      metric: kg / m2,
    };
  },
  examples: [
    {
      title: 'Sport model',
      inputs: { weight: 60, area: 500 },
      outputs: { loading: 17.28, cube: 9.27 },
      tolerance: 0.005,
    },
    {
      title: 'Published scale model',
      inputs: { weight: 269.5, area: 1700 },
      outputs: { loading: 22.83, cube: 6.64 },
      tolerance: 0.01,
    },
    {
      title: 'Metric glider',
      inputs: { scale: 'modelMetric', weight: 1200, area: 40 },
      outputs: { loading: 30, metric: 3, cube: 4.737949082 },
    },
    {
      title: 'Light airplane',
      inputs: { scale: 'fullUs', weight: 2550, area: 174 },
      outputs: { loading: 14.655172, cube: 17.77609206 },
    },
    {
      title: 'Full-size glider in metric',
      inputs: { scale: 'fullMetric', weight: 400, area: 10 },
      outputs: { typical: null, loading: 40, cube: 12.63453089 },
    },
  ],
});

import { check, defineFormula, f, steps } from 'formulast';
import { emc } from '../_shared/handbook-species';
import { handbook, maybe, maybeOut, need, sized, unitsInput } from '../_shared/shop-units';

const WEIGHT: [string, string] = ['oz', 'g'];
const weight = (label: string, when: { method: string | string[] }, help?: string) =>
  maybe(label, [0.01, 100000], [0.1, 3000000], { in: WEIGHT, when, help });
const weightOut = (label: string) => maybeOut(label, { in: WEIGHT });

export default defineFormula({
  title: 'Wood moisture content',
  summary:
    'Finds wood moisture content from wet and oven-dry weights, or the equilibrium moisture for a given climate.',
  about:
    'Wood moisture content is the weight of water as a percentage of the oven-dry weight, so green wood can exceed 100%. Weigh a sample, dry it in an oven until its weight stops falling, and weigh it again. Equilibrium moisture is where wood settles after long exposure to steady air. It uses the Hailwood–Horrobin equation from the Wood Handbook, which gives typical values; species and whether the wood is drying or taking up water shift the real figure. A target moisture gives the weight at which drying can stop.',
  tags: [
    'wood moisture content',
    'equilibrium moisture content',
    'emc',
    'oven dry method',
    'kiln drying',
    'lumber moisture',
    'hailwood horrobin',
    'how dry is my wood',
  ],
  equation:
    'MC = (wet − dry) ÷ dry × 100%\ntarget weight = dry × (1 + target ÷ 100)\nEMC = 1800/W × [Kh/(1 − Kh) + (K₁Kh + 2K₁K₂K²h²)/(1 + K₁Kh + K₁K₂K²h²)]\nW = 349 + 1.29T + 0.0135T², K = 0.805 + 0.000736T − 0.00000273T²\nK₁ = 6.27 − 0.00938T − 0.000303T², K₂ = 1.91 + 0.0407T − 0.000293T² (T in °C)',
  sources: [
    handbook('Eq. 4–2, Eq. 4–5, and Table 4–2'),
    handbook('Table 13–2, recommended moisture content'),
    {
      title:
        'W. T. Simpson (1973), Predicting equilibrium moisture content of wood by mathematical models, Wood and Fiber 5(1)',
    },
  ],
  inputs: {
    units: unitsInput('oz, °F', 'g, °C'),
    method: f.choice({
      label: 'Method',
      options: {
        weigh: 'Weigh a sample wet and oven-dry',
        climate: 'Equilibrium from temperature and humidity',
        target: 'Target weight from a known moisture',
      },
      default: 'weigh',
    }),
    wet: weight('Current weight', { method: ['weigh', 'target'] }),
    dry: weight('Oven-dry weight', { method: 'weigh' }),
    known: f.optional(
      f.percent({
        label: 'Current moisture content',
        min: 0,
        max: 300,
        when: { method: 'target' },
        help: 'From a moisture meter or an earlier oven test.',
      }),
    ),
    target: f.percent({
      label: 'Target moisture content',
      min: 0,
      max: 30,
      default: 8,
      when: { method: ['weigh', 'target'] },
      help: 'About 8% suits indoor furniture in most of the US.',
    }),
    temperature: sized('Air temperature', [30, 210, 70], [-1, 99, 21], {
      in: ['°F', '°C'],
      when: { method: 'climate' },
    }),
    humidity: f.optional(
      f.percent({ label: 'Relative humidity', min: 5, max: 95, when: { method: 'climate' } }),
    ),
  },
  outputs: {
    moisture: f.percent({ label: 'Moisture content', decimals: 1 }),
    guidance: f.text({ label: 'Compared with typical targets' }),
    water: weightOut('Water in the sample'),
    wetBasis: f.optional(
      f.percent({
        label: 'Water as a share of total weight',
        decimals: 1,
        help: 'The wet basis often used for firewood.',
      }),
    ),
    dryWeight: weightOut('Estimated oven-dry weight'),
    targetWeight: weightOut('Weight at the target moisture'),
    toLose: weightOut('Water still to lose'),
    curve: f.table({
      label: 'Moisture by humidity',
      columns: {
        rh: f.percent({ label: 'Relative humidity', decimals: 0 }),
        emc: f.percent({ label: 'Moisture content', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'rh',
    y: ['emc'],
    title: 'Equilibrium moisture at this temperature',
  },
  headline: { method: { target: 'targetWeight' } },
  compute: (i) => {
    const guide = (m: number) =>
      m < 4
        ? 'Below the range advised for woodwork'
        : m < 6
          ? 'In range for indoor woodwork in dry climates'
          : m <= 10
            ? 'Within the 6% to 10% range for indoor woodwork in most of the US'
            : m <= 14
              ? 'In the 9% to 14% range for outdoor woodwork in most of the US'
              : m < 30
                ? 'Above the range advised for indoor or outdoor woodwork'
                : 'At or above fiber saturation (about 30%), like green wood';
    if (i.method === 'climate') {
      const rh = need(i.humidity, 'humidity', 'relative humidity');
      const t = i.units === 'imperial' ? ((i.temperature - 32) * 5) / 9 : i.temperature;
      const m = emc(t, rh);
      return {
        moisture: m,
        guidance: guide(m),
        water: null,
        wetBasis: null,
        dryWeight: null,
        targetWeight: null,
        toLose: null,
        curve: steps(5, 95, 19).map((h) => ({ rh: h, emc: emc(t, h) })),
      };
    }
    const wet = need(i.wet, 'wet', 'current weight');
    let dry: number;
    let m: number;
    if (i.method === 'weigh') {
      dry = need(i.dry, 'dry', 'oven-dry weight');
      check(dry <= wet, 'The oven-dry weight can’t be more than the current weight.', 'dry');
      m = ((wet - dry) / dry) * 100;
      check(m <= 400, 'That is over 400% moisture. Check both weights.', 'dry');
    } else {
      m = need(i.known, 'known', 'current moisture content');
      dry = wet / (1 + m / 100);
    }
    const goal = dry * (1 + i.target / 100);
    return {
      moisture: m,
      guidance: guide(m),
      water: wet - dry,
      wetBasis: ((wet - dry) / wet) * 100,
      dryWeight: i.method === 'target' ? dry : null,
      targetWeight: goal,
      toLose: Math.max(0, wet - goal),
      curve: [],
    };
  },
  examples: [
    {
      title: 'Oven-dry test on a walnut sample',
      inputs: { wet: 4.6, dry: 4 },
      outputs: { moisture: 15, water: 0.6, wetBasis: 13.043478, targetWeight: 4.32, toLose: 0.28 },
      tolerance: 1e-5,
    },
    {
      title: 'Living room at 70 °F and 40% humidity',
      inputs: { method: 'climate', humidity: 40 },
      outputs: { moisture: 7.7 },
      tolerance: 0.05,
    },
    {
      title: 'Humid summer at 26.7 °C and 75%',
      inputs: { units: 'metric', method: 'climate', temperature: 26.7, humidity: 75 },
      outputs: { moisture: 14.2 },
      tolerance: 0.06,
    },
    {
      title: 'Kiln at 120 °F and 50% humidity',
      inputs: { method: 'climate', temperature: 120, humidity: 50 },
      outputs: { moisture: 8.2 },
      tolerance: 0.05,
    },
    {
      title: 'Metric green sample',
      inputs: { units: 'metric', method: 'weigh', wet: 180, dry: 100, target: 12 },
      outputs: { moisture: 80, targetWeight: 112, toLose: 68 },
    },
    {
      title: 'Drying a board from 18% to 8%',
      inputs: { units: 'metric', method: 'target', wet: 2360, known: 18 },
      outputs: { moisture: 18, dryWeight: 2000, targetWeight: 2160, toLose: 200 },
    },
    {
      title: 'Drying a turning blank',
      inputs: { method: 'target', wet: 60, known: 25, target: 10 },
      outputs: { dryWeight: 48, targetWeight: 52.8, toLose: 7.2 },
    },
  ],
  refusals: [
    { inputs: { wet: 10, dry: 12 }, message: 'oven-dry weight' },
    { inputs: { method: 'climate' }, message: 'relative humidity' },
  ],
});

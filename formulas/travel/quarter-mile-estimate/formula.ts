import { check, defineFormula, f } from 'formulast';

const MODELS = {
  fox: ['Fox (2001)', 6.269, 230],
  hale: ['Hale (1986)', 5.825, 234],
  huntington: ['Huntington (1958)', 6.29, 224],
} as const;
type M = keyof typeof MODELS;

const et = (m: M, w: number, p: number) => MODELS[m][1] * Math.cbrt(w / p);
const mph = (m: M, w: number, p: number) => MODELS[m][2] * Math.cbrt(p / w);

export default defineFormula({
  title: 'Quarter mile estimate',
  summary:
    'Estimates quarter-mile time and trap speed from weight and power, or power from a time slip.',
  about:
    'These empirical formulas scale quarter-mile performance with the cube root of the power-to-weight ratio. Use flywheel horsepower and the full race weight, driver included. Fox’s constants fit typical street cars, while Hale’s assume the better traction of a prepared race car. Trap speed is the more reliable guide to power, because elapsed time depends heavily on the launch, gearing, and driver. Weather, altitude, and aerodynamics also shift real results.',
  tags: [
    'quarter mile',
    '1/4 mile',
    'drag racing',
    'elapsed time',
    'trap speed',
    'horsepower from quarter mile',
    'how fast is my quarter mile',
    'et calculator',
    'power to weight',
    'hale formula',
  ],
  equation:
    'ET (s) = A × ∛(lb ÷ hp)\ntrap speed (mph) = B × ∛(hp ÷ lb)\nFox: A = 6.269, B = 230\nHale: A = 5.825, B = 234\nHuntington: A = 6.290, B = 224',
  sources: [
    {
      title: 'G. T. Fox, On the physics of drag racing, American Journal of Physics 41, 311 (1973)',
      url: 'https://doi.org/10.1119/1.1987216',
    },
    {
      title: 'J. Lucius, Predicting 1/4-mile ET and MPH from weight and horsepower',
      url: 'https://www.stealth316.com/2-calc-hp-et-mph.htm',
    },
  ],
  headline: { mode: { power: 'hpOut' } },
  inputs: {
    mode: f.choice({
      label: 'Estimate',
      default: 'time',
      options: { time: 'Time and speed from power', power: 'Power from a time slip' },
    }),
    weight: f.number({ label: 'Race weight with driver', unit: 'lb', min: 200, max: 20000 }),
    hp: f.optional(
      f.number({
        label: 'Flywheel horsepower',
        unit: 'hp',
        min: 10,
        max: 10000,
        when: { mode: 'time' },
      }),
    ),
    trap: f.optional(
      f.number({
        label: 'Trap speed',
        unit: 'mph',
        min: 30,
        max: 400,
        when: { mode: 'power' },
        help: 'Preferred for estimating power.',
      }),
    ),
    elapsed: f.optional(
      f.number({
        label: 'Elapsed time',
        unit: 's',
        min: 3,
        max: 40,
        when: { mode: 'power' },
        help: 'Used when trap speed is blank.',
      }),
    ),
    model: f.choice<M>({
      label: 'Formula',
      default: 'fox',
      options: {
        fox: 'Fox (typical street car)',
        hale: 'Hale (prepared race car)',
        huntington: 'Huntington (classic)',
      },
    }),
  },
  outputs: {
    etOut: f.optional(f.number({ label: 'Elapsed time', unit: 's', decimals: 2 })),
    trapOut: f.optional(f.number({ label: 'Trap speed', unit: 'mph', decimals: 1 })),
    trapKmh: f.optional(f.number({ label: 'Trap speed in km/h', unit: 'km/h', decimals: 1 })),
    hpOut: f.optional(f.number({ label: 'Estimated horsepower', unit: 'hp', decimals: 0 })),
    hpFromEt: f.optional(
      f.number({ label: 'Horsepower from elapsed time', unit: 'hp', decimals: 0 }),
    ),
    lbPerHp: f.number({ label: 'Weight per horsepower', unit: 'lb/hp', decimals: 2 }),
    models: f.table({
      label: 'Every formula',
      columns: {
        name: f.text({ label: 'Formula' }),
        time: f.optional(f.number({ label: 'Time', unit: 's', decimals: 2 })),
        speed: f.optional(f.number({ label: 'Trap speed', unit: 'mph', decimals: 1 })),
        power: f.optional(f.number({ label: 'Power', unit: 'hp', decimals: 0 })),
      },
    }),
  },
  compute: ({ mode, weight: w, hp, trap, elapsed, model }) => {
    const keys = Object.keys(MODELS) as M[];
    if (mode === 'time') {
      check(hp !== null, 'Enter the horsepower.', 'hp');
      const v = mph(model, w, hp);
      return {
        etOut: et(model, w, hp),
        trapOut: v,
        trapKmh: v * 1.609344,
        hpOut: null,
        hpFromEt: null,
        lbPerHp: w / hp,
        models: keys.map((k) => ({
          name: MODELS[k][0],
          time: et(k, w, hp),
          speed: mph(k, w, hp),
          power: null,
        })),
      };
    }
    check(trap !== null || elapsed !== null, 'Enter the trap speed or the elapsed time.', 'trap');
    const byEt = (k: M) => w * (MODELS[k][1] / elapsed!) ** 3;
    const by = (k: M) => (trap !== null ? w * (trap / MODELS[k][2]) ** 3 : byEt(k));
    const p = by(model);
    return {
      etOut: null,
      trapOut: null,
      trapKmh: null,
      hpOut: p,
      hpFromEt: trap !== null && elapsed !== null ? byEt(model) : null,
      lbPerHp: w / p,
      models: keys.map((k) => ({ name: MODELS[k][0], time: null, speed: null, power: by(k) })),
    };
  },
  examples: [
    {
      title: 'Street car with 400 hp',
      inputs: { weight: 3600, hp: 400 },
      outputs: { etOut: 13.04004549, trapOut: 110.5724671, lbPerHp: 9 },
    },
    {
      title: 'Hale formula',
      inputs: { weight: 3200, hp: 300, model: 'hale' },
      outputs: { etOut: 12.82, trapOut: 106.3 },
      tolerance: 0.05,
    },
    {
      title: 'Huntington formula',
      inputs: { weight: 3200, hp: 400, model: 'huntington' },
      outputs: { etOut: 12.58, trapOut: 112 },
    },
    {
      title: 'Power from a time slip',
      inputs: { mode: 'power', weight: 3500, trap: 115, elapsed: 12.5 },
      outputs: { hpOut: 437.5, hpFromEt: 441.5021419 },
    },
    {
      title: 'Power from elapsed time only',
      inputs: { mode: 'power', weight: 3000, elapsed: 11.65, model: 'hale' },
      outputs: { hpOut: 375 },
    },
  ],
  refusals: [{ inputs: { mode: 'power', weight: 3000 }, message: 'trap speed' }],
});

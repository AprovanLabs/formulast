import { check, defineFormula, f } from 'formulast';

const KEYS = ['p1', 'v1', 't1', 'p2', 'v2', 't2'] as const;

export default defineFormula({
  title: 'Combined gas law',
  summary: 'Applies the combined gas law, covering Boyle’s, Charles’s, and Gay-Lussac’s laws.',
  about:
    'For a fixed amount of gas, pressure × volume ÷ absolute temperature stays constant. Fill in five of the six values and leave blank the one you want. Pressures must be absolute and share a unit, and volumes must share a unit. Hold one quantity the same on both sides to get Boyle’s law (constant temperature), Charles’s law (constant pressure), or Gay-Lussac’s law (constant volume).',
  tags: [
    'combined gas law',
    'boyles law',
    'charles law',
    'gay-lussac',
    'gas laws',
    'boyle',
    'charles',
    'what if gas conditions change',
  ],
  equation: 'P₁·V₁ ÷ T₁ = P₂·V₂ ÷ T₂\nT in kelvin = °C + 273.15',
  headline: 'solved',
  solve: { inputs: ['pressure1', 'volume1', 'temp1', 'pressure2', 'volume2', 'temp2'], count: 5 },
  inputs: {
    pressure1: f.optional(f.number({ label: 'Initial pressure', min: 1e-9, max: 1e12 })),
    volume1: f.optional(f.number({ label: 'Initial volume', min: 1e-9, max: 1e12 })),
    temp1: f.optional(
      f.number({ label: 'Initial temperature', unit: '°C', min: -273, max: 20000 }),
    ),
    pressure2: f.optional(f.number({ label: 'Final pressure', min: 1e-9, max: 1e12 })),
    volume2: f.optional(f.number({ label: 'Final volume', min: 1e-9, max: 1e12 })),
    temp2: f.optional(
      f.number({
        label: 'Final temperature',
        unit: '°C',
        min: -273,
        max: 20000,
      }),
    ),
  },
  outputs: {
    v2: f.number({ label: 'Final volume' }),
    p2: f.number({ label: 'Final pressure' }),
    t2: f.number({ label: 'Final temperature', unit: '°C', decimals: 2 }),
    v1: f.number({ label: 'Initial volume' }),
    p1: f.number({ label: 'Initial pressure' }),
    t1: f.number({ label: 'Initial temperature', unit: '°C', decimals: 2 }),
    law: f.text({ label: 'Law that applies' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: (i) => {
    const given = [i.pressure1, i.volume1, i.temp1, i.pressure2, i.volume2, i.temp2];
    check(
      given.filter((x) => x === null).length === 1,
      'Fill in five values and leave exactly one blank.',
    );
    const solved = KEYS[given.indexOf(null)];
    const g = given.map((x) => x ?? 0);
    let [p1, v1, p2, v2] = [g[0], g[1], g[3], g[4]];
    let [T1, T2] = [g[2] + 273.15, g[5] + 273.15];
    if (solved === 'p1') p1 = (p2 * v2 * T1) / (T2 * v1);
    if (solved === 'v1') v1 = (p2 * v2 * T1) / (T2 * p1);
    if (solved === 't1') T1 = (p1 * v1 * T2) / (p2 * v2);
    if (solved === 'p2') p2 = (p1 * v1 * T2) / (T1 * v2);
    if (solved === 'v2') v2 = (p1 * v1 * T2) / (T1 * p2);
    if (solved === 't2') T2 = (p2 * v2 * T1) / (p1 * v1);
    check(
      T1 < 1e7 && T2 < 1e7,
      'These values imply an implausibly high temperature. Check the units.',
    );
    const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.abs(a);
    return {
      p1,
      v1,
      t1: T1 - 273.15,
      p2,
      v2,
      t2: T2 - 273.15,
      law: same(T1, T2)
        ? 'Boyle’s law'
        : same(p1, p2)
          ? 'Charles’s law'
          : same(v1, v2)
            ? 'Gay-Lussac’s law'
            : 'Combined gas law',
      solved,
    };
  },
  examples: [
    {
      title: 'Squeezing air in a syringe',
      inputs: { pressure1: 1, volume1: 10, temp1: 26.85, pressure2: 2, temp2: 26.85 },
      outputs: { v2: 5, law: 'Boyle’s law' },
    },
    {
      title: 'Warming a balloon',
      inputs: { pressure1: 100, volume1: 5, temp1: 26.85, pressure2: 100, temp2: 76.85 },
      outputs: { v2: 5.833333, law: 'Charles’s law' },
    },
    {
      title: 'Everything changes',
      inputs: { pressure1: 1, volume1: 1.5, temp1: 26.85, pressure2: 2, volume2: 1 },
      outputs: { t2: 126.85, law: 'Combined gas law' },
    },
  ],
  refusals: [{ inputs: { pressure1: 1 }, message: 'exactly one' }],
});

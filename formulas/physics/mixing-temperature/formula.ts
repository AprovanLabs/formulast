import { check, defineFormula, f } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

const HEAT = {
  water: ['Water', 4186],
  aluminum: ['Aluminum', 900],
  copper: ['Copper', 385],
  steel: ['Steel', 490],
  iron: ['Iron', 450],
  lead: ['Lead', 128],
  brass: ['Brass', 380],
  glass: ['Glass', 840],
  ethanol: ['Ethanol', 2440],
  oliveOil: ['Olive oil', 1970],
} as const;
type M = keyof typeof HEAT | 'custom';
const options = {
  ...Object.fromEntries(Object.entries(HEAT).map(([k, [n, c]]) => [k, `${n} (${c} J/(kg·K))`])),
  custom: 'Custom',
} as Record<M, string>;
const capacity = (m: M, custom: number | null, field: string) =>
  m === 'custom' ? need(custom, field, 'the specific heat') : HEAT[m][1];

export default defineFormula({
  title: 'Mixing temperature',
  summary:
    'Finds the final temperature when two substances mix, or how much of one to add to reach a target.',
  about:
    'In an insulated container, the heat one substance loses is the heat the other gains, so both settle at a temperature weighted by their mass and specific heat. Use it for mixing hot and cold water or for calorimetry problems. No heat is assumed to escape to the container or the room, and neither substance melts, boils, or reacts. Dropping a very hot metal into water can flash some of it to steam, which this leaves out.',
  tags: [
    'calorimetry',
    'thermal equilibrium',
    'final temperature',
    'mixing hot and cold water',
    'heat exchange',
    'specific heat',
    'mixture temperature',
  ],
  equation:
    'T = (m₁·c₁·T₁ + m₂·c₂·T₂) ÷ (m₁·c₁ + m₂·c₂)\nm₂ = m₁·c₁·(T − T₁) ÷ (c₂·(T₂ − T))\nQ = m₁·c₁·|T − T₁|',
  sources: [
    textbook(
      2,
      '1-4-heat-transfer-specific-heat-and-calorimetry',
      'Heat Transfer, Specific Heat, and Calorimetry',
    ),
  ],
  headline: { find: { amount: 'needed' } },
  inputs: {
    find: f.choice({
      label: 'Find',
      default: 'final',
      options: { final: 'Final temperature', amount: 'Amount of the second substance' },
    }),
    first: f.choice<M>({ label: 'First substance', options, default: 'water' }),
    c1: asked('Specific heat of the first', 'J/(kg·K)', 1, 20000, { first: 'custom' }),
    mass1: f.number({ label: 'Mass of the first', unit: 'kg', min: 1e-6, max: 1e12 }),
    temp1: f.number({ label: 'Temperature of the first', unit: '°C', min: -273, max: 6000 }),
    second: f.choice<M>({ label: 'Second substance', options, default: 'water' }),
    c2: asked('Specific heat of the second', 'J/(kg·K)', 1, 20000, { second: 'custom' }),
    mass2: asked('Mass of the second', 'kg', 1e-6, 1e12, { find: 'final' }),
    temp2: f.number({ label: 'Temperature of the second', unit: '°C', min: -273, max: 6000 }),
    target: asked('Target temperature', '°C', -273, 6000, { find: 'amount' }),
  },
  outputs: {
    final: f.number({ label: 'Final temperature', unit: '°C', decimals: 2 }),
    needed: f.optional(f.number({ label: 'Mass of the second needed', unit: 'kg' })),
    heat: f.number({ label: 'Heat exchanged', unit: 'kJ' }),
    change1: f.number({ label: 'Change in the first', unit: '°C', decimals: 2 }),
    change2: f.number({ label: 'Change in the second', unit: '°C', decimals: 2 }),
    total: f.number({ label: 'Combined mass', unit: 'kg' }),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const C1 = i.mass1 * capacity(i.first, i.c1, 'c1');
    const c2 = capacity(i.second, i.c2, 'c2');
    let m2: number;
    let T: number;
    if (i.find === 'final') {
      m2 = need(i.mass2, 'mass2', 'the mass of the second substance');
      T = (C1 * i.temp1 + m2 * c2 * i.temp2) / (C1 + m2 * c2);
    } else {
      T = need(i.target, 'target', 'the target temperature');
      check(
        (T - i.temp1) * (i.temp2 - T) > 0,
        'The target must lie between the two temperatures.',
        'target',
      );
      m2 = (C1 * (T - i.temp1)) / (c2 * (i.temp2 - T));
    }
    const water = [
      ...(i.first === 'water' ? [i.temp1, T] : []),
      ...(i.second === 'water' ? [i.temp2, T] : []),
    ];
    const odd = water.some((t) => t < 0 || t > 100);
    return {
      final: T,
      needed: i.find === 'amount' ? m2 : null,
      heat: (C1 * Math.abs(T - i.temp1)) / 1000,
      change1: T - i.temp1,
      change2: T - i.temp2,
      total: i.mass1 + m2,
      note: odd
        ? 'Water outside 0–100 °C would normally freeze or boil, which this result leaves out.'
        : null,
    };
  },
  examples: [
    {
      title: 'Hot and cold water for a bath',
      inputs: { mass1: 60, temp1: 60, mass2: 40, temp2: 15 },
      outputs: { final: 42, heat: 4520.88, note: null },
    },
    {
      title: 'Hot copper dropped in water',
      inputs: { first: 'copper', mass1: 0.2, temp1: 95, mass2: 0.3, temp2: 20 },
      outputs: { final: 24.3329832 },
    },
    {
      title: 'Cold water to reach 40 °C',
      inputs: { find: 'amount', mass1: 50, temp1: 65, temp2: 15, target: 40 },
      outputs: { needed: 50, total: 100 },
    },
    {
      title: 'Very hot iron in a little water',
      inputs: { mass1: 0.2, temp1: 60, second: 'iron', mass2: 2, temp2: 500 },
      outputs: {
        note: 'Water outside 0–100 °C would normally freeze or boil, which this result leaves out.',
      },
    },
    {
      title: 'Custom material',
      inputs: {
        first: 'custom',
        c1: 2000,
        mass1: 1,
        temp1: 80,
        second: 'custom',
        c2: 1000,
        mass2: 2,
        temp2: 20,
      },
      outputs: { final: 50 },
    },
  ],
  refusals: [
    { inputs: { find: 'amount', mass1: 1, temp1: 50, temp2: 10, target: 60 }, message: 'between' },
  ],
});

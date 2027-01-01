import { defineFormula, f } from 'formulast';
import { asked, FARADAY, kelvin, missing, NIST, need, R, textbook } from '../_shared/reactions';

// name, g/mol, electrons per formula unit, gas?
const PRODUCTS = {
  copper: ['Copper from Cu²⁺', 63.546, 2, false],
  silver: ['Silver from Ag⁺', 107.87, 1, false],
  nickel: ['Nickel from Ni²⁺', 58.693, 2, false],
  zinc: ['Zinc from Zn²⁺', 65.38, 2, false],
  gold: ['Gold from Au³⁺', 196.97, 3, false],
  chromium: ['Chromium from Cr³⁺', 51.996, 3, false],
  aluminum: ['Aluminum from Al³⁺', 26.982, 3, false],
  hydrogen: ['Hydrogen gas (H₂)', 2.016, 2, true],
  oxygen: ['Oxygen gas (O₂)', 31.998, 4, true],
  chlorine: ['Chlorine gas (Cl₂)', 70.9, 2, true],
} as const;
type P = keyof typeof PRODUCTS | 'custom';

export default defineFormula({
  title: 'Electrolysis',
  summary: 'Relates current, time, and the amount of metal plated or gas released by electrolysis.',
  about:
    'Faraday’s laws tie the amount produced at an electrode to the electric charge passed. Give any two of current, time, and mass produced. Current efficiency is the share of the charge that goes to the product you want; side reactions take the rest. Gas volumes use the ideal gas law at the chosen temperature and pressure. The current is assumed steady.',
  tags: [
    'electrolysis',
    'faradays law',
    'electroplating',
    'faraday constant',
    'mass deposited',
    'water splitting',
    'electrochemistry',
    'plating time',
  ],
  equation: 'Q = I·t\nn = Q·efficiency ÷ (z·F)\nm = n·M\nV = n·R·T ÷ P\nF = 96,485 C/mol',
  sources: [textbook('17-7-electrolysis', 'Electrolysis'), NIST],
  solve: { inputs: ['current', 'time', 'mass'], count: 2 },
  headline: 'solved',
  inputs: {
    product: f.choice<P>({
      label: 'Product',
      default: 'copper',
      options: {
        ...Object.fromEntries(Object.entries(PRODUCTS).map(([k, v]) => [k, v[0]])),
        custom: 'Custom',
      } as Record<P, string>,
    }),
    molarMass: asked('Molar mass of product', 'g/mol', 1, 1e5, { product: 'custom' }),
    electrons: f.optional(
      f.number({
        label: 'Electrons per formula unit (z)',
        min: 0.1,
        max: 100,
        when: { product: 'custom' },
      }),
    ),
    isGas: f.boolean({ label: 'Product is a gas', default: false, when: { product: 'custom' } }),
    current: f.optional(f.number({ label: 'Current', unit: 'A', min: 1e-9, max: 1e9 })),
    time: f.optional(f.number({ label: 'Time', unit: 'min', min: 1e-6, max: 1e9 })),
    mass: f.optional(f.number({ label: 'Mass produced', unit: 'g', min: 1e-12, max: 1e12 })),
    efficiency: f.percent({ label: 'Current efficiency', min: 1, max: 100, default: 100 }),
    temperature: f.number({
      label: 'Gas temperature',
      unit: '°C',
      min: -200,
      max: 2000,
      default: 25,
      advanced: true,
    }),
    pressure: f.number({
      label: 'Gas pressure',
      unit: 'atm',
      min: 0.001,
      max: 1000,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    grams: f.number({ label: 'Mass produced', unit: 'g' }),
    minutes: f.number({ label: 'Time', unit: 'min' }),
    amps: f.number({ label: 'Current', unit: 'A' }),
    gasVolume: f.optional(f.number({ label: 'Volume of gas', unit: 'L' })),
    moles: f.number({ label: 'Amount produced', unit: 'mol' }),
    charge: f.number({ label: 'Charge passed', unit: 'C' }),
    ampHours: f.number({ label: 'Charge in amp-hours', unit: 'Ah' }),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: (i) => {
    const blank = missing(
      { current: i.current, time: i.time, mass: i.mass },
      'Give exactly two of current, time, and mass.',
    );
    let M: number, z: number, gas: boolean;
    if (i.product === 'custom') {
      M = need(i.molarMass, 'molarMass', 'the molar mass');
      z = need(i.electrons, 'electrons', 'the number of electrons');
      gas = i.isGas;
    } else [, M, z, gas] = PRODUCTS[i.product];
    const perMole = (z * FARADAY) / (i.efficiency / 100);
    const Q = blank === 'mass' ? i.current! * i.time! * 60 : (i.mass! / M) * perMole;
    const n = Q / perMole;
    return {
      grams: i.mass ?? n * M,
      minutes: i.time ?? Q / i.current! / 60,
      amps: i.current ?? Q / (i.time! * 60),
      gasVolume: gas ? ((n * R * kelvin(i.temperature)) / (i.pressure * 101325)) * 1000 : null,
      moles: n,
      charge: Q,
      ampHours: Q / 3600,
      solved: { mass: 'grams', time: 'minutes', current: 'amps' }[blank],
    };
  },
  examples: [
    {
      title: 'Copper plating for an hour',
      inputs: { current: 2, time: 60 },
      outputs: { grams: 2.37098837, charge: 7200 },
    },
    {
      title: 'Time to plate 5 g of silver',
      inputs: { product: 'silver', current: 1.5, mass: 5 },
      outputs: { minutes: 49.6921872 },
    },
    {
      title: 'Hydrogen from splitting water',
      inputs: { product: 'hydrogen', current: 10, time: 30, efficiency: 90 },
      outputs: { gasVolume: 2.05388493 },
    },
    {
      title: 'Current needed for aluminum',
      inputs: { product: 'aluminum', time: 1440, mass: 1000 },
      outputs: { amps: 124.163707 },
    },
    {
      title: 'Custom product',
      inputs: { product: 'custom', molarMass: 118.71, electrons: 2, current: 1, time: 10 },
      outputs: { moles: 0.00310928089 },
    },
  ],
  refusals: [{ inputs: { current: 1 }, message: 'exactly two' }],
});

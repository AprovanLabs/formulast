import { check, defineFormula, f } from 'formulast';
import { CODATA, PRESSURE, pressureUnit, R } from '../_shared/chem';

export default defineFormula({
  title: 'Ideal gas law',
  summary: 'Solves the ideal gas law for pressure, volume, amount, or temperature.',
  about:
    'Fill in three of pressure, volume, amount, and temperature, and leave the fourth blank. Use absolute pressure, which counts the atmosphere as well. The ideal gas law fits air and similar gases well near everyday conditions. It loses accuracy at high pressure and close to the point where a gas condenses. Add a molar mass to get the gas density.',
  tags: [
    'ideal gas law',
    'pv=nrt',
    'gas laws',
    'molar volume',
    'gas density',
    'moles of gas',
    'pressure',
    'how many moles of gas',
  ],
  equation: 'P·V = n·R·T\nR = 8.314462618 J/(mol·K)\nρ = P·M ÷ (R·T)',
  sources: [CODATA],
  inputs: {
    pressure: f.optional(f.number({ label: 'Pressure', min: 1e-9, max: 1e9 })),
    unit: pressureUnit(),
    volume: f.optional(f.number({ label: 'Volume', unit: 'L', min: 1e-9, max: 1e12 })),
    moles: f.optional(f.number({ label: 'Amount of gas', unit: 'mol', min: 1e-12, max: 1e12 })),
    temperature: f.optional(
      f.number({
        label: 'Temperature',
        unit: '°C',
        min: -273,
        max: 20000,
        help: 'Leave exactly one of the four blank.',
      }),
    ),
    molarMass: f.optional(
      f.number({
        label: 'Molar mass',
        unit: 'g/mol',
        min: 1,
        max: 1000,
        advanced: true,
        help: 'Air is about 28.97.',
      }),
    ),
  },
  outputs: {
    n: f.number({ label: 'Amount of gas', unit: 'mol' }),
    p: f.number({ label: 'Pressure', help: 'In the pressure unit chosen.' }),
    v: f.number({ label: 'Volume', unit: 'L' }),
    t: f.number({ label: 'Temperature', unit: '°C', decimals: 2 }),
    kelvin: f.number({ label: 'Temperature in kelvin', unit: 'K', decimals: 2 }),
    density: f.optional(f.number({ label: 'Gas density', unit: 'g/L' })),
    mass: f.optional(f.number({ label: 'Mass of gas', unit: 'g' })),
    solved: f.text({ label: 'Solved for' }),
  },
  compute: ({ pressure, unit, volume, moles, temperature, molarMass }) => {
    check(
      [pressure, volume, moles, temperature].filter((x) => x === null).length === 1,
      'Fill in three values and leave exactly one blank.',
    );
    const k = PRESSURE[unit];
    let P = (pressure ?? 0) * k;
    let V = (volume ?? 0) / 1000;
    let n = moles ?? 0;
    let T = (temperature ?? 0) + 273.15;
    let solved = 't';
    if (pressure === null) [P, solved] = [(n * R * T) / V, 'p'];
    else if (volume === null) [V, solved] = [(n * R * T) / P, 'v'];
    else if (moles === null) [n, solved] = [(P * V) / (R * T), 'n'];
    else T = (P * V) / (n * R);
    check(T < 1e7, 'These values imply an implausibly high temperature. Check the units.');
    return {
      n,
      p: P / k,
      v: V * 1000,
      t: T - 273.15,
      kelvin: T,
      density: molarMass === null ? null : (n * molarMass) / (V * 1000),
      mass: molarMass === null ? null : n * molarMass,
      solved,
    };
  },
  examples: [
    {
      title: 'Air in a 10 L container',
      inputs: { pressure: 1, volume: 10, temperature: 25, molarMass: 28.97 },
      outputs: { n: 0.408741, density: 1.18412 },
      tolerance: 0.00001,
    },
    {
      title: 'One mole at room conditions',
      inputs: { pressure: 1, moles: 1, temperature: 25, volume: null, molarMass: null },
      outputs: { v: 24.4654 },
      tolerance: 0.0001,
    },
    {
      title: 'Pressure of 2 mol in 10 L',
      inputs: {
        unit: 'kpa',
        volume: 10,
        moles: 2,
        temperature: 26.85,
        pressure: null,
        molarMass: null,
      },
      outputs: { p: 498.8678 },
      tolerance: 0.0001,
    },
    {
      title: 'Temperature from the rest',
      inputs: { pressure: 1, volume: 24.79, moles: 1, temperature: null, molarMass: null },
      outputs: { t: 28.9557 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { pressure: 1, volume: 1 }, message: 'exactly one' }],
});

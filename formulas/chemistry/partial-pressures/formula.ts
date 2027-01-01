import { check, defineFormula, f, sum } from 'formulast';
import { PRESSURE, pressureUnit } from '../_shared/chem';
import { asked, byPressureUnit, kelvin, need, R, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Partial pressures',
  summary: 'Splits the pressure of a gas mixture among its components using Dalton’s law.',
  about:
    'In an ideal gas mixture, each gas contributes pressure in proportion to its share of the molecules. Enter the amounts in moles, or as volume percentages, which give the same shares. Either give the total pressure or let the volume and temperature set it. If the gas was collected over water, add the vapor pressure of water at that temperature to correct for it. Real gases stray from this at high pressure.',
  tags: [
    'daltons law',
    'partial pressure',
    'mole fraction',
    'gas mixture',
    'gas collected over water',
    'dalton',
    'partial pressures',
  ],
  equation: 'xᵢ = nᵢ ÷ n total\nPᵢ = xᵢ·P total\nP total = n·R·T ÷ V\nP dry = P total − P water',
  sources: [
    textbook(
      '9-3-stoichiometry-of-gaseous-substances-mixtures-and-reactions',
      'Stoichiometry of Gaseous Substances, Mixtures, and Reactions',
    ),
  ],
  headline: { basis: { known: 'main' } },
  inputs: {
    gases: f.table({
      label: 'Gases',
      min: 1,
      max: 20,
      columns: {
        name: f.text({ label: 'Gas', maxLength: 30, default: '' }),
        amount: f.number({ label: 'Amount (mol or %)', min: 0, max: 1e12 }),
      },
    }),
    unit: pressureUnit(),
    basis: f.choice({
      label: 'Total pressure',
      default: 'known',
      options: { known: 'Known', volume: 'From volume and temperature' },
    }),
    total: f.optional(
      f.number({
        label: 'Total pressure',
        unit: 'atm',
        follows: byPressureUnit,
        min: 1e-9,
        max: 1e9,
        when: { basis: 'known' },
      }),
    ),
    volume: asked('Volume', 'L', 1e-6, 1e12, { basis: 'volume' }, 'Amounts must be in moles.'),
    temperature: f.number({
      label: 'Temperature',
      unit: '°C',
      min: -250,
      max: 5000,
      default: 25,
      when: { basis: 'volume' },
    }),
    water: f.number({
      label: 'Water vapor pressure',
      unit: 'atm',
      follows: byPressureUnit,
      min: 0,
      max: 1e6,
      default: 0,
      advanced: true,
      help: 'For gas collected over water: about 23.8 mmHg (0.0313 atm) at 25 °C.',
    }),
  },
  outputs: {
    pressure: f.number({ label: 'Total pressure', unit: 'atm', follows: byPressureUnit }),
    dry: f.optional(
      f.number({ label: 'Pressure of the dry gases', unit: 'atm', follows: byPressureUnit }),
    ),
    main: f.number({ label: 'Largest partial pressure', unit: 'atm', follows: byPressureUnit }),
    mainGas: f.text({ label: 'Main component' }),
    parts: f.table({
      label: 'Components',
      columns: {
        name: f.text({ label: 'Gas' }),
        fraction: f.number({ label: 'Mole fraction', decimals: 4 }),
        partial: f.number({ label: 'Partial pressure', unit: 'atm', follows: byPressureUnit }),
      },
    }),
  },
  compute: (i) => {
    const n = sum(i.gases.map((g) => g.amount));
    check(n > 0, 'Enter an amount above zero for at least one gas.', 'gases');
    let dry: number;
    let total: number;
    if (i.basis === 'known') {
      total = need(i.total, 'total', 'the total pressure');
      check(i.water < total, 'The water vapor pressure must be below the total pressure.', 'water');
      dry = total - i.water;
    } else {
      const v = need(i.volume, 'volume', 'the volume') / 1000;
      dry = (n * R * kelvin(i.temperature)) / v / PRESSURE[i.unit];
      total = dry + i.water;
    }
    const parts = i.gases.map((g, k) => {
      const p = (g.amount / n) * dry;
      return { name: g.name.trim() || `Gas ${k + 1}`, fraction: p / total, partial: p };
    });
    const top = parts.reduce((a, b) => (b.partial > a.partial ? b : a));
    if (i.water > 0)
      parts.push({ name: 'Water vapor', fraction: i.water / total, partial: i.water });
    return {
      pressure: total,
      dry: i.water > 0 ? dry : null,
      main: top.partial,
      mainGas: top.name,
      parts,
    };
  },
  examples: [
    {
      title: 'Air at sea level',
      inputs: {
        gases: [
          { name: 'N2', amount: 78.08 },
          { name: 'O2', amount: 20.95 },
          { name: 'Ar', amount: 0.93 },
          { name: 'CO2', amount: 0.04 },
        ],
        total: 1,
      },
      outputs: { main: 0.7808, parts: [{}, { partial: 0.2095 }, {}, {}] },
    },
    {
      title: 'Enriched oxygen mix',
      inputs: {
        gases: [
          { name: 'O2', amount: 32 },
          { name: 'N2', amount: 68 },
        ],
        unit: 'bar',
        total: 4,
      },
      outputs: { parts: [{ partial: 1.28 }, { partial: 2.72 }] },
    },
    {
      title: 'Two gases in a flask',
      inputs: {
        gases: [
          { name: 'He', amount: 0.2 },
          { name: 'Ne', amount: 0.3 },
        ],
        unit: 'kpa',
        basis: 'volume',
        volume: 10,
        temperature: 25,
      },
      outputs: { pressure: 123.947851, main: 74.3687109 },
    },
    {
      title: 'Oxygen collected over water',
      inputs: { gases: [{ name: 'O2', amount: 1 }], unit: 'mmhg', total: 755, water: 23.8 },
      outputs: { dry: 731.2 },
    },
    {
      title: 'In psi',
      inputs: { gases: [{ amount: 1 }, { amount: 3 }], unit: 'psi', total: 100 },
      outputs: { main: 75, mainGas: 'Gas 2' },
    },
  ],
});

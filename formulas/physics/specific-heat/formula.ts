import { check, defineFormula, f } from 'formulast';
import { duration } from '../_shared/common';
import { materialInputs, materialValue } from '../_shared/materials';

const HEAT = {
  water: ['Water', 4186],
  ice: ['Ice', 2090],
  air: ['Air', 1005],
  aluminum: ['Aluminum', 900],
  glass: ['Glass', 840],
  concrete: ['Concrete', 880],
  steel: ['Steel', 490],
  copper: ['Copper', 385],
  oliveOil: ['Olive oil', 1970],
} as const;

export default defineFormula({
  title: 'Specific heat',
  summary:
    'Works out the heat needed to change the temperature of a material and how long a heater takes.',
  about:
    'The heat needed is the mass times the specific heat capacity times the temperature change. Cooling gives a negative result. The material is assumed to stay in one phase, so melting and boiling are left out, and the listed capacities are typical values near room temperature. Real heaters take longer because some heat escapes.',
  tags: [
    'specific heat',
    'heat capacity',
    'calorimetry',
    'thermal energy',
    'heating',
    'temperature',
    'heat',
    'how much heat to warm up',
  ],
  equation: 'Q = m·c·ΔT\ntime = Q ÷ P',
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e12 }),
    start: f.number({ label: 'Starting temperature', unit: '°C', min: -273, max: 6000 }),
    end: f.number({ label: 'Final temperature', unit: '°C', min: -273, max: 6000 }),
    ...materialInputs(HEAT, 'water', 'J/(kg·K)', 'Custom specific heat', 1, 20000),
    power: f.optional(f.number({ label: 'Heater power', unit: 'W', min: 0.001, max: 1e12 })),
  },
  outputs: {
    heat: f.number({ label: 'Heat transferred', unit: 'kJ' }),
    kwh: f.number({ label: 'In kilowatt-hours', unit: 'kWh' }),
    kcal: f.number({ label: 'In kilocalories', unit: 'kcal' }),
    change: f.number({ label: 'Temperature change', unit: '°C' }),
    capacity: f.number({ label: 'Heat capacity of the object', unit: 'J/K' }),
    seconds: f.optional(f.number({ label: 'Heating time', unit: 's' })),
    time: f.optional(f.text({ label: 'Heating time in words' })),
  },
  compute: ({ mass, start, end, material, custom, power }) => {
    const c = materialValue(HEAT, material, custom);
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    if (material === 'water')
      check(
        lo >= 0 && hi <= 100,
        'Water stays liquid between 0 and 100 °C. Keep both temperatures in that range.',
      );
    if (material === 'ice')
      check(hi <= 0, 'Ice melts above 0 °C. Keep both temperatures at or below freezing.');
    const change = end - start;
    const q = mass * c * change;
    const seconds = power !== null && q > 0 ? q / power : null;
    return {
      heat: q / 1000,
      kwh: q / 3.6e6,
      kcal: q / 4184,
      change,
      capacity: mass * c,
      seconds,
      time: seconds === null ? null : duration(seconds),
    };
  },
  examples: [
    {
      title: 'Boiling a kettle',
      inputs: { mass: 1.5, start: 20, end: 100, power: 2000 },
      outputs: { heat: 502.32, seconds: 251.16, kwh: 0.139533 },
      tolerance: 0.00001,
    },
    {
      title: 'Aluminum cooling down',
      inputs: { mass: 2, start: 70, end: 20, material: 'aluminum', power: null },
      outputs: { heat: -90, change: -50, seconds: null },
    },
    {
      title: 'Custom material',
      inputs: { mass: 0.5, start: 10, end: 30, material: 'custom', custom: 1000, power: null },
      outputs: { heat: 10, capacity: 500 },
    },
  ],
  refusals: [{ inputs: { mass: 1, start: 20, end: 150 }, message: 'liquid' }],
});

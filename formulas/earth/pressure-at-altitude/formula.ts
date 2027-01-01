import { check, defineFormula, f, solve, steps } from 'formulast';
import { ISA, P0, R_AIR, standard } from '../_shared/air';

/** Boiling point of water in °C, from the Antoine equation (−20 to 100 °C, mmHg). */
const boiling = (pa: number) => 1730.63 / (8.07131 - Math.log10(pa / 133.322)) - 233.426;

export default defineFormula({
  title: 'Air pressure at altitude',
  summary:
    'Gives the standard air pressure, temperature, and density at an altitude, or the altitude for a pressure.',
  about:
    'The International Standard Atmosphere describes average conditions from sea level up through the stratosphere. Give an altitude, or give a measured station pressure to find the matching pressure altitude. Weather routinely moves real pressure by a percent or two, which shifts the inferred altitude by 100 m or more. The boiling point of water is shown for altitudes up to 11 km.',
  tags: [
    'air pressure',
    'barometric pressure',
    'atmospheric pressure',
    'altitude',
    'standard atmosphere',
    'pressure altitude',
    'boiling point',
    'pressure at elevation',
  ],
  equation:
    'Below 11 km: T = 288.15 − 0.0065·h\nP = 101325·(T ÷ 288.15)^5.2559\nρ = P ÷ (287.05·T)\nboiling point: log₁₀ P(mmHg) = 8.07131 − 1730.63 ÷ (233.426 + T)',
  sources: [ISA, { title: 'Dortmund Data Bank, Antoine constants for water' }],
  headline: 'solved',
  solve: { inputs: ['altitude', 'pressure'], count: 1 },
  inputs: {
    unit: f.choice({ label: 'Altitude unit', default: 'm', options: { m: 'Meters', ft: 'Feet' } }),
    altitude: f.optional(
      f.number({
        label: 'Altitude',
        unit: 'm',
        follows: { unit: { ft: { unit: 'ft' } } },
        min: -2000,
        max: 160000,
      }),
    ),
    pressure: f.optional(
      f.number({
        label: 'Measured station pressure',
        unit: 'hPa',
        min: 1,
        max: 1080,
      }),
    ),
  },
  outputs: {
    hpa: f.number({ label: 'Air pressure', unit: 'hPa', decimals: 1 }),
    meters: f.number({ label: 'Altitude', unit: 'm', decimals: 0 }),
    feet: f.number({ label: 'Altitude in feet', unit: 'ft', decimals: 0 }),
    inhg: f.number({ label: 'Pressure in inHg', unit: 'inHg', decimals: 2 }),
    psi: f.number({ label: 'Pressure in psi', unit: 'psi', decimals: 2 }),
    share: f.percent({ label: 'Share of sea-level pressure', decimals: 1 }),
    temperature: f.number({ label: 'Standard temperature', unit: '°C', decimals: 1 }),
    density: f.number({ label: 'Air density', unit: 'kg/m³', decimals: 3 }),
    boil: f.optional(f.number({ label: 'Boiling point of water', unit: '°C', decimals: 1 })),
    solved: f.text({ label: 'Solved for' }),
    profile: f.table({
      label: 'Pressure profile',
      columns: {
        km: f.number({ label: 'Altitude', unit: 'km', decimals: 1 }),
        hpa: f.number({ label: 'Pressure', unit: 'hPa', decimals: 1 }),
      },
    }),
  },
  chart: { type: 'line', table: 'profile', x: 'km', y: ['hpa'], title: 'Pressure with altitude' },
  compute: ({ altitude, unit, pressure }) => {
    check((altitude === null) !== (pressure === null), 'Fill in either altitude or pressure.');
    const h =
      altitude !== null
        ? altitude * (unit === 'ft' ? 0.3048 : 1)
        : solve((x) => standard(x).p - pressure! * 100, -600, 50000)!;
    check(
      h !== null && h >= -500 && h <= 47000,
      'Choose an altitude between −500 and 47,000 m (−1,640 to 154,000 ft).',
      altitude !== null ? 'altitude' : 'pressure',
    );
    const { t, p } = standard(h);
    return {
      hpa: p / 100,
      meters: h,
      feet: h / 0.3048,
      inhg: p / 3386.389,
      psi: p / 6894.757,
      share: (100 * p) / P0,
      temperature: t - 273.15,
      density: p / (R_AIR * t),
      boil: h <= 11000 ? boiling(p) : null,
      solved: altitude !== null ? 'hpa' : unit === 'ft' ? 'feet' : 'meters',
      profile: steps(0, Math.max(5, Math.ceil((h * 1.25) / 1000)), 26).map((km) => ({
        km,
        hpa: standard(Math.min(km, 50) * 1000).p / 100,
      })),
    };
  },
  examples: [
    {
      title: 'Denver',
      inputs: { altitude: 1609 },
      outputs: { hpa: 834.31, temperature: 4.54, density: 1.0467 },
      tolerance: 0.02,
    },
    {
      title: 'Sea level',
      inputs: { altitude: 0 },
      outputs: { hpa: 1013.25, inhg: 29.92, boil: 100 },
      tolerance: 0.05,
    },
    {
      title: 'Edge of the stratosphere',
      inputs: { altitude: 11000 },
      outputs: { hpa: 226.32, temperature: -56.5, density: 0.3639 },
      tolerance: 0.02,
    },
    {
      title: 'Weather balloon at 30 km',
      inputs: { altitude: 30000 },
      outputs: { hpa: 11.719, temperature: -46.5, boil: null },
      tolerance: 0.01,
    },
    {
      title: 'Altitude from pressure',
      inputs: { pressure: 540.2 },
      outputs: { meters: 5000, solved: 'meters' },
      tolerance: 1,
    },
    {
      title: 'Summit of Everest in feet',
      inputs: { altitude: 29029, unit: 'ft' },
      outputs: { hpa: 314.44 },
      tolerance: 0.05,
    },
  ],
});

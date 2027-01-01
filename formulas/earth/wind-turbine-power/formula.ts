import { check, defineFormula, f, steps } from 'formulast';
import { ISA, pressureAt, R_AIR } from '../_shared/air';

const SPEED = { ms: 1, kmh: 1 / 3.6, mph: 0.44704, kn: 1852 / 3600 };
const bySpeed = { speedUnit: { kmh: { unit: 'km/h' }, mph: { unit: 'mph' }, kn: { unit: 'kn' } } };
const BETZ = 16 / 27;

export default defineFormula({
  title: 'Wind turbine power',
  summary:
    'Estimates the power in the wind and the electricity a turbine of a given rotor size can produce.',
  about:
    'Wind power grows with the cube of wind speed, so doubling the speed gives eight times the power. No rotor can capture more than 59.3% of it, the Betz limit. Large modern turbines reach about 40 to 50% and small ones often 20 to 35%. Given a rated power, the yearly estimate treats the entered speed as an average and spreads it over a Rayleigh distribution, the usual simple model of how wind varies. Use the speed at hub height, and prefer the maker’s power curve when you have one.',
  tags: [
    'wind turbine power',
    'wind power',
    'betz limit',
    'wind energy',
    'power in the wind',
    'wind turbine output',
    'annual energy production',
    'how much power from wind',
  ],
  equation:
    'P wind = ½·ρ·A·v³\nP out = min(rated, Cp·(1 − losses)·P wind)\nA = π·D² ÷ 4\nRayleigh: f(v) = (π·v ÷ 2v̄²)·exp(−π·v² ÷ 4v̄²)',
  sources: [
    {
      title: 'US Department of Energy, How Do Wind Turbines Work?',
      url: 'https://www.energy.gov/eere/wind/how-do-wind-turbines-work',
    },
    { title: 'Manwell, McGowan, and Rogers, Wind Energy Explained, 2nd ed. (Wiley, 2009)' },
    ISA,
  ],
  inputs: {
    speedUnit: f.choice({
      label: 'Speed unit',
      default: 'ms',
      options: { ms: 'm/s', kmh: 'km/h', mph: 'mph', kn: 'Knots' },
    }),
    speed: f.number({
      label: 'Wind speed at hub height',
      unit: 'm/s',
      min: 0.1,
      max: 300,
      follows: bySpeed,
    }),
    diameter: f.number({ label: 'Rotor diameter', unit: 'm', min: 0.1, max: 500 }),
    efficiency: f.percent({ label: 'Rotor power coefficient Cp', min: 1, max: 59.26, default: 40 }),
    rated: f.optional(
      f.number({
        label: 'Rated power',
        unit: 'kW',
        min: 0.01,
        max: 1e6,
        help: 'Caps the output. Needed for the yearly energy estimate.',
      }),
    ),
    losses: f.percent({
      label: 'Generator and other losses',
      min: 0,
      max: 90,
      default: 10,
      advanced: true,
    }),
    cutIn: f.number({
      label: 'Cut-in speed',
      unit: 'm/s',
      min: 0,
      max: 20,
      default: 3,
      advanced: true,
    }),
    cutOut: f.number({
      label: 'Cut-out speed',
      unit: 'm/s',
      min: 5,
      max: 60,
      default: 25,
      advanced: true,
    }),
    elevation: f.number({
      label: 'Site elevation',
      unit: 'm',
      min: -400,
      max: 6000,
      default: 0,
      advanced: true,
    }),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      min: -60,
      max: 60,
      default: 15,
      advanced: true,
    }),
  },
  outputs: {
    output: f.number({ label: 'Turbine output', unit: 'kW' }),
    state: f.text({ label: 'Operating state' }),
    available: f.number({ label: 'Power in the wind', unit: 'kW' }),
    limit: f.number({ label: 'Betz limit', unit: 'kW' }),
    density: f.number({ label: 'Wind power density', unit: 'W/m²', decimals: 0 }),
    area: f.number({ label: 'Swept area', unit: 'm²' }),
    air: f.number({ label: 'Air density', unit: 'kg/m³', decimals: 3 }),
    yearly: f.optional(
      f.number({
        label: 'Estimated yearly energy',
        unit: 'kWh',
        decimals: 0,
        help: 'If the entered speed is the yearly average.',
      }),
    ),
    note: f.optional(f.text({ label: 'Note' })),
    capacity: f.optional(f.percent({ label: 'Capacity factor', decimals: 1 })),
    curve: f.table({
      label: 'Power curve',
      columns: {
        speed: f.number({ label: 'Wind speed', unit: 'm/s', decimals: 1, follows: bySpeed }),
        output: f.number({ label: 'Output', unit: 'kW' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'speed',
    y: ['output'],
    title: 'Estimated power curve',
  },
  compute: (i) => {
    const k = SPEED[i.speedUnit];
    const v = i.speed * k;
    check(v <= 80, 'Enter a wind speed of at most 80 m/s (about 180 mph).', 'speed');
    check(i.cutOut > i.cutIn, 'The cut-out speed must be above the cut-in speed.', 'cutOut');
    const rho = pressureAt(i.elevation) / (R_AIR * (i.temperature + 273.15));
    const A = (Math.PI * i.diameter ** 2) / 4;
    const wind = (s: number) => (0.5 * rho * A * s ** 3) / 1000;
    const gain = (i.efficiency / 100) * (1 - i.losses / 100);
    const cap = i.rated ?? Infinity;
    const out = (s: number) => (s < i.cutIn || s > i.cutOut ? 0 : Math.min(cap, gain * wind(s)));
    // Average output over a Rayleigh distribution, integrating between cut-in and cut-out.
    const N = 300;
    const h = (i.cutOut - i.cutIn) / N;
    const below = (s: number) => -Math.expm1((-Math.PI * s * s) / (4 * v * v));
    let mean = 0;
    for (let j = 0; i.rated !== null && j < N; j++) {
      const s = i.cutIn + j * h;
      mean += (below(s + h) - below(s)) * out(s + h / 2);
    }
    // Without a rating, stop the curve near where real turbines usually reach theirs.
    const top =
      i.rated === null
        ? Math.min(Math.max(i.cutOut, Math.min(v, 40)), Math.max(12, v * 1.25))
        : Math.max(i.cutOut, Math.min(v, 40));
    return {
      output: out(v),
      state:
        v < i.cutIn
          ? 'Below cut-in speed'
          : v > i.cutOut
            ? 'Shut down above cut-out speed'
            : gain * wind(v) >= cap
              ? 'At rated power'
              : 'Generating',
      available: wind(v),
      limit: BETZ * wind(v),
      density: 0.5 * rho * v ** 3,
      area: A,
      air: rho,
      yearly: i.rated === null ? null : mean * 8760,
      note:
        i.rated === null
          ? 'Output is uncapped. Enter a rated power for yearly energy and the full power curve.'
          : null,
      capacity: i.rated === null ? null : (100 * mean) / i.rated,
      curve: steps(0, top, 51).map((s) => ({ speed: s / k, output: out(s) })),
    };
  },
  examples: [
    {
      title: 'Utility-scale turbine',
      inputs: { speed: 8, diameter: 120, rated: 3000 },
      outputs: { available: 3546.73249, output: 1276.8237 },
    },
    {
      title: 'Yearly energy for the same turbine',
      inputs: { speed: 8, diameter: 120, rated: 3000 },
      outputs: { yearly: 12194583.1 },
      tolerance: 20000,
    },
    {
      title: 'Small home turbine in mph',
      inputs: { speedUnit: 'mph', speed: 20, diameter: 5, efficiency: 30 },
      outputs: { output: 2.32075286, yearly: null },
    },
    {
      title: 'High site in km/h',
      inputs: { speedUnit: 'kmh', speed: 36, diameter: 10, elevation: 1500, temperature: 5 },
      outputs: { available: 41.5875492 },
    },
    {
      title: 'Capped at rated power',
      inputs: { speedUnit: 'kn', speed: 30, diameter: 20, rated: 50 },
      outputs: { output: 50, state: 'At rated power' },
    },
  ],
});

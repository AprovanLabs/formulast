import { check, defineFormula, f } from 'formulast';
import { MAINS_CAUTION } from '../_shared/parts';

const awgArea = (n: number) => {
  const d = 0.127 * 92 ** ((36 - n) / 39);
  return (Math.PI * d * d) / 4;
};
const awgName = (n: number) => (n >= 1 ? `${n} AWG` : `${1 - n}/0 AWG`);
const AWG = [24, 22, 20, 18, 16, 14, 12, 10, 8, 6, 4, 3, 2, 1, 0, -1, -2, -3];
const METRIC = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];

const SIZES: Record<string, { area: number; name: string; family: 'awg' | 'mm' }> = {};
for (const a of METRIC)
  SIZES[`mm${String(a).replace('.', '_')}`] = { area: a, name: `${a} mm²`, family: 'mm' };
for (const n of AWG)
  SIZES[n >= 1 ? `awg${n}` : `awg${1 - n}_0`] = {
    area: awgArea(n),
    name: awgName(n),
    family: 'awg',
  };

// Ω·mm²/m at 20 °C and temperature coefficient per °C.
const METAL = {
  copper: { rho: 1 / 58, alpha: 0.00393 },
  aluminum: { rho: 1 / (58 * 0.61), alpha: 0.00403 },
};

export default defineFormula({
  title: 'Wire voltage drop',
  summary: 'Estimates voltage lost along a cable run and the smallest wire that meets your limit.',
  about:
    'Every wire has resistance, so some voltage is lost on the way to the load. Enter the one-way length; the return path is included for DC and single-phase runs. Many codes recommend keeping drop under about 3% on a branch circuit and 5% overall. The estimate uses solid-conductor resistance and ignores AC reactance, which matters on large cables. A wire that passes on voltage drop can still be too thin for the current.',
  tags: [
    'voltage drop',
    'wire gauge',
    'awg',
    'cable size',
    'wire size',
    'wiring',
    'conductor',
    'electrical',
    'what size wire do i need',
  ],
  equation:
    'R = ρ × L ÷ A, with ρ = ρ₂₀ × (1 + α(T − 20))\nDC or single phase: drop = 2 × I × R\nthree phase: drop = √3 × I × R',
  sources: [
    { title: 'NBS Handbook 100, Copper Wire Tables (1966)' },
    { title: 'NBS Handbook 109, Aluminum Wire Tables (1972)' },
    { title: 'ASTM B258, Standard specification for AWG sizes' },
  ],
  caution: MAINS_CAUTION,
  inputs: {
    voltage: f.number({
      label: 'Supply voltage',
      unit: 'V',
      min: 1,
      max: 1e5,
      help: 'Line-to-line for three phase.',
    }),
    current: f.number({ label: 'Load current', unit: 'A', min: 0.01, max: 5000 }),
    length: f.number({ label: 'One-way length', min: 0.1, max: 1e5 }),
    lengthUnit: f.choice({
      label: 'Length unit',
      default: 'm',
      options: { m: 'Meters', ft: 'Feet' },
    }),
    size: f.choice({
      label: 'Wire size',
      options: Object.fromEntries(Object.entries(SIZES).map(([k, s]) => [k, s.name])),
    }),
    system: f.choice({
      label: 'Circuit',
      default: 'single',
      options: { single: 'DC or single phase', three: 'Three phase' },
    }),
    metal: f.choice({
      label: 'Conductor',
      default: 'copper',
      options: { copper: 'Copper', aluminum: 'Aluminum' },
    }),
    limit: f.percent({ label: 'Allowed drop', min: 0.1, max: 50, default: 3, advanced: true }),
    temperature: f.number({
      label: 'Conductor temperature',
      unit: '°C',
      min: -40,
      max: 150,
      default: 20,
      advanced: true,
      help: 'Heavily loaded building wire often runs near 75 °C.',
    }),
  },
  outputs: {
    percent: f.percent({ label: 'Voltage drop', decimals: 2 }),
    drop: f.number({ label: 'Volts lost', unit: 'V', decimals: 2 }),
    atLoad: f.number({ label: 'Voltage at the load', unit: 'V', decimals: 2 }),
    loss: f.number({ label: 'Power lost in the wire', unit: 'W', decimals: 1 }),
    resistance: f.number({ label: 'Resistance of one conductor', unit: 'Ω' }),
    suggested: f.text({ label: 'Smallest size within the limit' }),
    maxLength: f.number({ label: 'Longest run within the limit', unit: 'm', decimals: 1 }),
  },
  compute: ({ voltage, current, length, lengthUnit, size, system, metal, limit, temperature }) => {
    const m = lengthUnit === 'ft' ? length * 0.3048 : length;
    const { rho, alpha } = METAL[metal];
    const r = rho * (1 + alpha * (temperature - 20));
    const k = system === 'three' ? Math.sqrt(3) : 2;
    const wires = system === 'three' ? 3 : 2;
    const s = SIZES[size];
    const dropFor = (area: number) => (k * current * r * m) / area;
    const resistance = (r * m) / s.area;
    const drop = dropFor(s.area);
    check(
      drop < voltage,
      'The drop exceeds the supply voltage. Use thicker wire, less current, or a shorter run.',
      'size',
    );
    const allowed = (voltage * limit) / 100;
    const fit = Object.values(SIZES).find(
      (o) => o.family === s.family && dropFor(o.area) <= allowed,
    );
    return {
      percent: (drop / voltage) * 100,
      drop,
      atLoad: voltage - drop,
      loss: wires * current * current * resistance,
      resistance,
      suggested: fit ? fit.name : 'Larger than the sizes listed',
      maxLength: (allowed * s.area) / (k * current * r),
    };
  },
  examples: [
    {
      title: '16 A over 30 m of 2.5 mm²',
      inputs: { voltage: 230, current: 16, length: 30, size: 'mm2_5' },
      outputs: { drop: 6.62068966, percent: 2.87856072, suggested: '2.5 mm²' },
    },
    {
      title: '12 AWG, 100 ft at 120 V',
      inputs: { voltage: 120, current: 15, length: 100, lengthUnit: 'ft', size: 'awg12' },
      outputs: { drop: 4.76, resistance: 0.1588 },
      tolerance: 0.01,
    },
    {
      title: 'Three-phase aluminum feeder at 75 °C',
      inputs: {
        voltage: 400,
        current: 100,
        length: 150,
        size: 'mm50',
        system: 'three',
        metal: 'aluminum',
        temperature: 75,
      },
      outputs: { drop: 17.942, loss: 3107.64556 },
    },
  ],
  refusals: [
    { inputs: { voltage: 12, current: 50, length: 100, size: 'mm1' }, message: 'exceeds' },
  ],
});

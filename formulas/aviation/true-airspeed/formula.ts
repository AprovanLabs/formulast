import { check, defineFormula, f } from 'formulast';
import { FOOT, FORMULARY, G, KNOT, need, PLANNING } from '../_shared/flight';

const R = 287.05287;
const P0 = 101325;
const T0 = 288.15;
const sound = (t: number) => Math.sqrt(1.4 * R * t) / KNOT;
const A0 = sound(T0);
const isaT = (h: number) => T0 - 0.0065 * Math.min(h, 11000);
const isaP = (h: number) => {
  const k = G / (0.0065 * R);
  if (h <= 11000) return P0 * (isaT(h) / T0) ** k;
  return P0 * (216.65 / T0) ** k * Math.exp((-G * (h - 11000)) / (R * 216.65));
};
const impact = (m: number) => (1 + 0.2 * m * m) ** 3.5 - 1;
const machOf = (q: number) => Math.sqrt(5 * ((q + 1) ** (2 / 7) - 1));

export default defineFormula({
  title: 'True airspeed',
  summary:
    'Converts calibrated airspeed to true airspeed and Mach number at altitude, or back again.',
  about:
    'An airspeed indicator reads low in thin air. This finds the speed through the air from the pressure altitude and outside air temperature, allowing for compressibility as fast aircraft need. Leave the temperature blank to assume a standard day. If your gauge shows indicated or total air temperature, choose that and set the probe’s recovery factor. It covers subsonic flight up to 65,000 ft and assumes the indicator’s calibration error has already been removed.',
  tags: [
    'tas',
    'mach number',
    'calibrated airspeed',
    'equivalent airspeed',
    'e6b',
    'speed of sound',
    'how fast am i really flying',
  ],
  equation:
    'qc = p₀ [(1 + 0.2 (CAS/a₀)²)^3.5 − 1]\nM = √(5 [(qc/p + 1)^(2/7) − 1])\nTAS = M × a, where a = √(1.4 R T)\nOAT = TAT ÷ (1 + 0.2 K M²)',
  sources: [FORMULARY, { title: 'ICAO Doc 7488, Manual of the ICAO Standard Atmosphere' }],
  caution: PLANNING,
  inputs: {
    given: f.choice({
      label: 'Known speed',
      default: 'cas',
      options: { cas: 'Calibrated airspeed', tas: 'True airspeed', mach: 'Mach number' },
    }),
    cas: f.optional(
      f.number({
        label: 'Calibrated airspeed',
        unit: 'kt',
        min: 10,
        max: 660,
        when: { given: 'cas' },
      }),
    ),
    tas: f.optional(
      f.number({ label: 'True airspeed', unit: 'kt', min: 10, max: 750, when: { given: 'tas' } }),
    ),
    mach: f.optional(
      f.number({ label: 'Mach number', min: 0.01, max: 1, when: { given: 'mach' } }),
    ),
    altitude: f.number({ label: 'Pressure altitude', unit: 'ft', min: -2000, max: 65000 }),
    temperature: f.optional(
      f.number({
        label: 'Air temperature',
        unit: '°C',
        min: -90,
        max: 60,
        help: 'Leave blank for the standard atmosphere.',
      }),
    ),
    reading: f.choice({
      label: 'Temperature reading',
      default: 'outside',
      advanced: true,
      options: { outside: 'Outside (static) air', indicated: 'Indicated or total air' },
    }),
    recovery: f.number({
      label: 'Probe recovery factor',
      min: 0,
      max: 1,
      default: 1,
      advanced: true,
      when: { reading: 'indicated' },
    }),
  },
  outputs: {
    trueSpeed: f.number({ label: 'True airspeed', unit: 'kt', decimals: 1 }),
    machNumber: f.number({ label: 'Mach number', decimals: 3 }),
    calibrated: f.number({ label: 'Calibrated airspeed', unit: 'kt', decimals: 1 }),
    equivalent: f.number({ label: 'Equivalent airspeed', unit: 'kt', decimals: 1 }),
    soundSpeed: f.number({ label: 'Speed of sound', unit: 'kt', decimals: 1 }),
    outside: f.number({ label: 'Outside air temperature', unit: '°C', decimals: 1 }),
    deviation: f.number({ label: 'Deviation from standard', unit: '°C', decimals: 1 }),
  },
  headline: { given: { tas: 'calibrated' } },
  compute: (i) => {
    const h = i.altitude * FOOT;
    const p = isaP(h);
    const k = i.reading === 'indicated' && i.temperature !== null ? i.recovery : 0;
    const read = i.temperature === null ? isaT(h) : i.temperature + 273.15;
    let m: number;
    if (i.given === 'cas')
      m = machOf((P0 * impact(need(i.cas, 'cas', 'the calibrated airspeed') / A0)) / p);
    else if (i.given === 'mach') m = need(i.mach, 'mach', 'the Mach number');
    else {
      const r2 = (need(i.tas, 'tas', 'the true airspeed') / sound(read)) ** 2;
      const d = 1 - 0.2 * k * r2;
      check(d > 0, 'That is supersonic. This covers flight up to Mach 1.');
      m = Math.sqrt(r2 / d);
    }
    check(m <= 1 + 1e-9, 'That is supersonic. This covers flight up to Mach 1.');
    const t = read / (1 + 0.2 * k * m * m);
    const a = sound(t);
    return {
      trueSpeed: m * a,
      machNumber: m,
      calibrated: A0 * machOf((p * impact(m)) / P0),
      equivalent: m * A0 * Math.sqrt(p / P0),
      soundSpeed: a,
      outside: t - 273.15,
      deviation: t - isaT(h),
    };
  },
  examples: [
    {
      title: 'Light aircraft at 8,500 ft',
      inputs: { cas: 120, altitude: 8500, temperature: 5 },
      outputs: { machNumber: 0.212196311, trueSpeed: 137.9062168, calibrated: 120 },
    },
    {
      title: 'Formulary example with probe heating',
      inputs: { cas: 250, altitude: 10000, temperature: 2, reading: 'indicated', recovery: 0.8 },
      outputs: { machNumber: 0.4523, outside: -6.72, trueSpeed: 287.7 },
      tolerance: 0.1,
    },
    {
      title: 'Jet cruise at Mach 0.8',
      inputs: { given: 'mach', mach: 0.8, altitude: 39000 },
      outputs: { trueSpeed: 458.8553679, outside: -56.5, deviation: 0 },
      tolerance: 0.001,
    },
    {
      title: 'Sea level on a standard day',
      inputs: { given: 'tas', tas: 150, altitude: 0 },
      outputs: { calibrated: 150, equivalent: 150, soundSpeed: 661.4786 },
      tolerance: 0.001,
    },
  ],
  refusals: [{ inputs: { cas: 500, altitude: 40000 }, message: 'supersonic' }],
});

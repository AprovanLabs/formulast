import { check, defineFormula, f } from 'formulast';
import { pressureAt } from '../_shared/air';
import { toC, toF } from '../_shared/common';

// Constants of Romps (2017).
const TT = 273.16,
  RA = 287.04,
  RV = 461,
  CVA = 719,
  CVV = 1418,
  CVL = 4119,
  G = 9.81;
const CPA = CVA + RA,
  CPV = CVV + RV;
const EXPO = (CPV - CVL) / RV;
const HEAT = (2.374e6 - (CVV - CVL) * TT) / RV;
const sat = (T: number) => 611.65 * (T / TT) ** EXPO * Math.exp(HEAT * (1 / TT - 1 / T));

/** Root of an increasing function by bisection. */
function root(fn: (x: number) => number, lo: number, hi: number) {
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (fn(m) < 0) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

const FT = 0.3048;
const deg = { units: { us: { unit: '°F' } } };
const len = { units: { us: { unit: 'ft' } } };

export default defineFormula({
  title: 'Cloud base',
  summary:
    'Estimates the height of cumulus cloud bases from surface temperature and dew point or humidity.',
  about:
    'Rising air cools until its moisture condenses, and that level, the lifting condensation level, marks the flat base of cumulus clouds. The estimate uses Romps’s exact solution for a parcel lifted from the surface. It works best on sunny afternoons when the lower air is well mixed. It does not describe layered clouds, clouds formed aloft, or early mornings with a shallow layer of cool air near the ground. The rule of thumb of 400 ft per °C is shown for comparison.',
  tags: [
    'cloud base',
    'cloud ceiling',
    'lifting condensation level',
    'lcl',
    'cumulus',
    'cloud height',
    'how high are the clouds',
    'dew point spread',
    'gliding',
  ],
  equation:
    '1 = RH·x^(−a)·e^(b(1−x)),  x = T ÷ T_LCL\na = c_pm/R_m + (c_vl − c_pv)/R_v\nb = −(E₀ᵥ − (c_vv − c_vl)·T_trip) ÷ (R_v·T)\nz_LCL = c_pm·(T − T_LCL) ÷ g\np_LCL = p·(T_LCL ÷ T)^(c_pm/R_m)',
  sources: [
    {
      title:
        'Romps (2017), Exact Expression for the Lifting Condensation Level, J. Atmos. Sci. 74, 3891',
      url: 'https://davidromps.com/papers/pubs-2016-lcl.html',
    },
  ],
  caution:
    'A rough estimate for general interest. Pilots should rely on official weather reports and forecasts.',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'metric',
      options: { metric: 'Metric (°C, m)', us: 'US (°F, ft)' },
    }),
    temperature: f.number({
      label: 'Air temperature',
      unit: '°C',
      min: -40,
      max: 55,
      follows: { units: { us: { unit: '°F', min: -40, max: 131 } } },
    }),
    moisture: f.choice({
      label: 'Moisture given as',
      default: 'dew',
      options: { dew: 'Dew point', rh: 'Relative humidity' },
    }),
    dew: f.optional(
      f.number({
        label: 'Dew point',
        unit: '°C',
        min: -80,
        max: 55,
        when: { moisture: 'dew' },
        follows: { units: { us: { unit: '°F', min: -112, max: 131 } } },
      }),
    ),
    humidity: f.optional(
      f.percent({ label: 'Relative humidity', min: 2, max: 100, when: { moisture: 'rh' } }),
    ),
    elevation: f.number({
      label: 'Ground elevation',
      unit: 'm',
      min: -500,
      max: 6000,
      default: 0,
      follows: { units: { us: { unit: 'ft', min: -1600, max: 19000 } } },
    }),
  },
  outputs: {
    base: f.number({ label: 'Cloud base above ground', unit: 'm', decimals: 0, follows: len }),
    msl: f.number({ label: 'Cloud base above sea level', unit: 'm', decimals: 0, follows: len }),
    baseTemp: f.number({
      label: 'Temperature at cloud base',
      unit: '°C',
      decimals: 1,
      follows: deg,
    }),
    pressure: f.number({ label: 'Pressure at cloud base', unit: 'hPa', decimals: 0 }),
    dewPoint: f.number({ label: 'Dew point', unit: '°C', decimals: 1, follows: deg }),
    rh: f.percent({ label: 'Relative humidity', decimals: 0 }),
    thumb: f.number({
      label: 'Rule-of-thumb estimate',
      unit: 'm',
      decimals: 0,
      follows: len,
      help: '400 ft for each °C between temperature and dew point.',
    }),
  },
  compute: (i) => {
    const us = i.units === 'us';
    const c = (v: number) => (us ? toC(v) : v);
    const outT = (v: number) => (us ? toF(v) : v);
    const outL = (v: number) => (us ? v / FT : v);
    const t = c(i.temperature);
    const T = t + 273.15;
    const z0 = us ? i.elevation * FT : i.elevation;
    const p = pressureAt(z0);
    let rh: number, td: number;
    if (i.moisture === 'dew') {
      check(i.dew !== null, 'Enter the dew point.', 'dew');
      td = c(i.dew);
      check(td <= t + 1e-9, 'The dew point can’t be above the air temperature.', 'dew');
      rh = Math.min(1, sat(td + 273.15) / sat(T));
      check(rh >= 0.01, 'That dew point is unrealistically far below the air temperature.', 'dew');
    } else {
      check(i.humidity !== null, 'Enter the relative humidity.', 'humidity');
      rh = i.humidity / 100;
      const target = rh * sat(T);
      td = root((x) => sat(x) - target, 150, T) - 273.15;
    }
    const pv = rh * sat(T);
    const q = (RA * pv) / (RV * p + (RA - RV) * pv);
    const Rm = (1 - q) * RA + q * RV;
    const cpm = (1 - q) * CPA + q * CPV;
    const a = cpm / Rm - EXPO;
    const b = -HEAT / T;
    const x = rh >= 1 ? 1 : root((x) => Math.log(rh) - a * Math.log(x) + b * (1 - x), 1, 4);
    const Tl = T / x;
    const z = (cpm * (T - Tl)) / G;
    return {
      base: outL(z),
      msl: outL(z + z0),
      baseTemp: outT(Tl - 273.15),
      pressure: (p * (1 / x) ** (cpm / Rm)) / 100,
      dewPoint: outT(td),
      rh: rh * 100,
      thumb: outL(400 * FT * (t - td)),
    };
  },
  examples: [
    {
      title: 'Summer afternoon',
      inputs: { temperature: 25, dew: 15 },
      outputs: { base: 1270.06565, rh: 53.7979489 },
    },
    {
      title: 'From relative humidity',
      inputs: { temperature: 30, moisture: 'rh', humidity: 40 },
      outputs: { base: 1907.59831 },
    },
    {
      title: 'Denver in US units',
      inputs: { units: 'us', temperature: 85, dew: 60, elevation: 5280 },
      outputs: { base: 5794.12404 },
    },
    {
      title: 'Cold, dry air',
      inputs: { temperature: -10, moisture: 'rh', humidity: 10 },
      outputs: { base: 3093.73286 },
    },
    { title: 'Saturated air', inputs: { temperature: 12, dew: 12 }, outputs: { base: 0 } },
  ],
  refusals: [{ inputs: { temperature: 10, dew: 12 }, message: 'above' }],
});

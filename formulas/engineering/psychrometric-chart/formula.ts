import { type Conditions, check, defineFormula, f, formatNumber } from 'formulast';
import {
  enthalpy,
  PSI,
  pressureAt,
  pws,
  ratioFromWet,
  ratioOf,
  type State,
  satRatio,
  scale,
  stateOf,
  T_MAX,
  T_MIN,
  toF,
  vaporOf,
} from './air';

const CFM = 1 / (0.3048 ** 3 * 60);

function num(
  label: string,
  [m, u, k]: [string, string, number],
  min: number,
  max: number,
  o: { default?: number; help?: string; advanced?: boolean; when?: Conditions } = {},
) {
  const r = (x: number) => Number((x * k).toPrecision(4));
  return f.number({
    label,
    unit: m,
    min,
    max,
    ...o,
    follows: {
      units: {
        us: {
          unit: u,
          min: r(min),
          max: r(max),
          convert: k,
          ...(o.default === undefined ? {} : { default: r(o.default) }),
        },
      },
    },
  });
}
const temp = (label: string, min: number, when?: Conditions) =>
  f.number({
    label,
    unit: '°C',
    min,
    max: T_MAX,
    ...(when ? { when } : {}),
    follows: { units: { us: { unit: '°F', min: toF(min), max: toF(T_MAX), convert: [1.8, 32] } } },
  });
const out = (label: string, m: string, u: string, decimals = 1, help?: string) =>
  f.number({
    label,
    unit: m,
    decimals,
    ...(help ? { help } : {}),
    follows: { units: { us: { unit: u } } },
  });
const tOut = (l: string, help?: string) => out(l, '°C', '°F', 1, help);
const wOut = (l: string, help?: string) => out(l, 'g/kg', 'gr/lb', 2, help);
const hOut = (l: string, help?: string) => out(l, 'kJ/kg', 'Btu/lb', 2, help);
const vOut = (l: string) => out(l, 'm³/kg', 'ft³/lb', 3);
const rhOut = (l: string) => f.percent({ label: l, decimals: 1 });

const two = { mode: 'process' };
const rh = (l: string, when: Conditions) => f.percent({ label: l, min: 1, max: 100, when });
const W: [string, string, number] = ['g/kg', 'gr/lb', 7];
const W_HELP = 'Mass of water vapor per mass of dry air.';

function describe(a: State, b: State): string {
  const dt = b.t - a.t;
  const dw = b.w - a.w;
  const hot = Math.abs(dt) < 0.05 ? '' : dt > 0 ? 'heating' : 'cooling';
  const wet = Math.abs(dw) < 2e-5 ? '' : dw > 0 ? 'humidifying' : 'dehumidifying';
  if (!hot && !wet) return 'No change';
  if (hot === 'cooling' && wet === 'humidifying' && Math.abs(b.wet - a.wet) < 0.5)
    return 'Evaporative cooling';
  if (!wet) return `Sensible ${hot}`;
  if (!hot)
    return wet === 'humidifying'
      ? 'Humidifying at constant temperature'
      : 'Dehumidifying at constant temperature';
  return `${hot[0].toUpperCase()}${hot.slice(1)} and ${wet}`;
}

export default defineFormula({
  title: 'Psychrometric chart',
  summary:
    'Finds moist air properties and the heat and moisture needed to move between two conditions.',
  about:
    'Uses the ASHRAE psychrometric equations with Hyland–Wexler saturation pressure. All ratios, enthalpies, and volumes are per unit mass of dry air. Enthalpy is zero for dry air at 0 °C in metric units and at 0 °F in US units, each from its own ASHRAE equation. Below freezing, the dew point is the frost point over ice and the wet bulb assumes an iced wick. For a process, positive values add heat or moisture to the air. Sensible heat is the enthalpy change at the starting humidity ratio and latent heat is the rest, so the enthalpy of added water or condensate is included. The sensible heat ratio is shown only between 0 and 1. Airflow is measured at the starting condition. The path is a straight line on the chart, held to the saturation curve where that line would cross it.',
  tags: [
    'psychrometrics',
    'wet bulb temperature',
    'moist air',
    'enthalpy of air',
    'humidity ratio',
    'hvac',
    'sensible heat ratio',
    'cooling coil load',
    'dehumidification',
    'what is the wet bulb temperature',
  ],
  equation:
    'W = 0.621945·pw ÷ (p − pw)\nh = 1.006·t + W(2501 + 1.86·t) kJ/kg\nv = 287.042·T(1 + 1.607858·W) ÷ p m³/kg\nW = [(2501 − 2.326·t*)·Ws* − 1.006(t − t*)] ÷ (2501 + 1.86·t − 4.186·t*)\nQ = ṁ(h₂ − h₁)',
  sources: [
    { title: 'ASHRAE Handbook—Fundamentals (2017), Chapter 1: Psychrometrics' },
    {
      title:
        'Hyland and Wexler (1983), Formulations for the thermodynamic properties of the saturated phases of H2O, ASHRAE Transactions 89(2A)',
    },
  ],
  layout: 'canvas',
  headline: { mode: { process: 'heatChange', single: 'enthalpy' } },
  inputs: {
    units: f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' }),
    mode: f.choice({
      label: 'Show',
      options: { process: 'Process between two states', single: 'One state' },
      default: 'process',
    }),
    known: f.choice({
      label: 'Humidity given as',
      default: 'rh',
      options: {
        rh: 'Relative humidity',
        wet: 'Wet-bulb temperature',
        dew: 'Dew point',
        ratio: 'Humidity ratio',
      },
    }),
    dryBulb: temp('Dry-bulb temperature', T_MIN),
    humidity: rh('Relative humidity', { known: 'rh' }),
    wetBulb: temp('Wet-bulb temperature', -60, { known: 'wet' }),
    dewPoint: temp('Dew point', -80, { known: 'dew' }),
    ratio: num('Humidity ratio', W, 0.01, 200, { when: { known: 'ratio' }, help: W_HELP }),
    endDryBulb: temp('Final dry-bulb temperature', T_MIN, two),
    endHumidity: rh('Final relative humidity', { ...two, known: 'rh' }),
    endWetBulb: temp('Final wet-bulb temperature', -60, { ...two, known: 'wet' }),
    endDewPoint: temp('Final dew point', -80, { ...two, known: 'dew' }),
    endRatio: num('Final humidity ratio', W, 0.01, 200, { when: { ...two, known: 'ratio' } }),
    airflow: f.optional(
      num('Airflow', ['m³/h', 'cfm', CFM], 1, 1e7, {
        when: two,
        help: 'Optional, measured at the starting condition. Adds the total load and water rate.',
      }),
    ),
    altitude: num('Altitude', ['m', 'ft', 1 / 0.3048], -500, 5000, { default: 0, advanced: true }),
    pressure: f.optional(
      num('Barometric pressure', ['kPa', 'psia', 1000 / PSI], 50, 110, {
        advanced: true,
        help: 'Station pressure, not corrected to sea level. Overrides altitude.',
      }),
    ),
  },
  outputs: {
    enthalpy: f.number({
      label: 'Enthalpy',
      unit: 'kJ/kg',
      decimals: 2,
      follows: {
        units: { us: { unit: 'Btu/lb' } },
        mode: { process: { label: 'Starting enthalpy' } },
      },
    }),
    wetBulbTemp: f.optional(tOut('Wet-bulb temperature')),
    dewPointTemp: f.optional(tOut('Dew point')),
    relHumidity: f.optional(rhOut('Relative humidity')),
    humidityRatio: f.optional(wOut('Humidity ratio', W_HELP)),
    specificVolume: f.optional(vOut('Specific volume')),
    process: f.optional(f.text({ label: 'Process', maxLength: 80 })),
    heatChange: f.optional(hOut('Heat added to the air', 'Negative means heat is removed.')),
    sensibleHeat: f.optional(hOut('Sensible heat')),
    latentHeat: f.optional(hOut('Latent heat')),
    sensibleRatio: f.optional(
      f.number({ label: 'Sensible heat ratio', decimals: 2, help: 'Sensible heat ÷ total heat.' }),
    ),
    moistureChange: f.optional(wOut('Moisture added', 'Negative means moisture is removed.')),
    totalLoad: f.optional(
      f.number({
        label: 'Total load',
        unit: 'kW',
        decimals: 2,
        follows: { units: { us: { unit: 'Btu/h', decimals: 0 } } },
      }),
    ),
    waterRate: f.optional(out('Water added', 'kg/h', 'lb/h', 2)),
    states: f.table({
      label: 'Air properties',
      columns: {
        state: f.text({ label: 'State', maxLength: 12 }),
        dryBulb: tOut('Dry bulb'),
        relHumidity: rhOut('Relative humidity'),
        wetBulb: tOut('Wet bulb'),
        dewPoint: f.optional(tOut('Dew point')),
        humidityRatio: wOut('Humidity ratio'),
        enthalpy: hOut('Enthalpy'),
        specificVolume: vOut('Specific volume'),
        density: out('Density', 'kg/m³', 'lb/ft³', 4),
        vaporPressure: out('Vapor pressure', 'kPa', 'psia', 3),
        pressure: out('Barometric pressure', 'kPa', 'psia', 2),
      },
    }),
    path: f.hidden(
      f.table({
        label: 'Path on the chart',
        columns: {
          dryBulb: tOut('Dry bulb'),
          humidityRatio: wOut('Humidity ratio'),
          saturation: wOut('Saturation'),
          relHumidity: rhOut('Relative humidity'),
          enthalpy: hOut('Enthalpy'),
        },
      }),
    ),
  },
  chart: {
    type: 'line',
    table: 'path',
    title: 'Humidity ratio along the path',
    x: 'dryBulb',
    y: ['humidityRatio', 'saturation'],
    when: two,
  },
  compute: (i) => {
    const us = i.units === 'us';
    const s = scale(us);
    const p = i.pressure === null ? pressureAt(i.altitude * s.z) : i.pressure * s.p;
    const tu = us ? '°F' : '°C';
    const read = (names: string[], vals: number[]): State => {
      const t = s.tIn(vals[0]);
      const k = ['rh', 'wet', 'dew', 'ratio'].indexOf(i.known) + 1;
      const field = names[k];
      const x = vals[k];
      let w: number;
      if (k === 1) w = ratioOf((x / 100) * pws(t), p);
      else if (k === 4) {
        w = x / s.w;
        check(
          w <= satRatio(t, p) * (1 + 1e-9),
          `That is more moisture than the air can hold. The most at this temperature is ${formatNumber(Math.floor(satRatio(t, p) * s.w * 100) / 100)} ${us ? 'gr/lb' : 'g/kg'}.`,
          field,
        );
        w = Math.min(w, satRatio(t, p));
      } else {
        const y = s.tIn(x);
        check(
          y <= t + 1e-9,
          `The ${k === 2 ? 'wet-bulb temperature' : 'dew point'} can’t be above the dry-bulb temperature (${formatNumber(vals[0])} ${tu}).`,
          field,
        );
        const c = Math.min(y, t);
        w = k === 2 ? ratioFromWet(t, c, p, us) : satRatio(c, p);
        check(
          w > 0,
          'That wet-bulb depression is too large to be possible. Check both readings.',
          field,
        );
      }
      check(w >= 1e-7, 'The air is too dry for these equations.', field);
      const st = stateOf(t, w, p, us);
      if (k === 2) st.wet = Math.min(s.tIn(x), t);
      return st;
    };
    const T = (x: number) => s.tOut(x);
    const row = (name: string, a: State) => ({
      state: name,
      dryBulb: T(a.t),
      relHumidity: a.rh * 100,
      wetBulb: T(a.wet),
      dewPoint: a.dew === null ? null : T(a.dew),
      humidityRatio: a.w * s.w,
      enthalpy: a.h,
      specificVolume: a.v,
      density: (1 + a.w) / a.v,
      vaporPressure: vaporOf(a.w, p) / s.p,
      pressure: p / s.p,
    });
    const a = read(
      ['dryBulb', 'humidity', 'wetBulb', 'dewPoint', 'ratio'],
      [i.dryBulb, i.humidity, i.wetBulb, i.dewPoint, i.ratio],
    );
    const none = {
      wetBulbTemp: null,
      dewPointTemp: null,
      relHumidity: null,
      humidityRatio: null,
      specificVolume: null,
      process: null,
      heatChange: null,
      sensibleHeat: null,
      latentHeat: null,
      sensibleRatio: null,
      moistureChange: null,
      totalLoad: null,
      waterRate: null,
    };
    if (i.mode === 'single') {
      const r = row('Air', a);
      return {
        ...none,
        enthalpy: a.h,
        wetBulbTemp: r.wetBulb,
        dewPointTemp: r.dewPoint,
        relHumidity: r.relHumidity,
        humidityRatio: r.humidityRatio,
        specificVolume: r.specificVolume,
        states: [r],
        path: [],
      };
    }
    const b = read(
      ['endDryBulb', 'endHumidity', 'endWetBulb', 'endDewPoint', 'endRatio'],
      [i.endDryBulb, i.endHumidity, i.endWetBulb, i.endDewPoint, i.endRatio],
    );
    const z = (x: number, e: number) => (Math.abs(x) < e ? 0 : x);
    const dh = z(b.h - a.h, 1e-9);
    const qs = z(enthalpy(b.t, a.w, us) - a.h, 1e-9);
    const ql = z(dh - qs, 1e-9);
    const dw = z(b.w - a.w, 1e-12);
    const shr = Math.abs(dh) > 1e-6 ? qs / dh : null;
    // Mass of dry air per hour.
    const m = i.airflow === null ? null : (i.airflow * (us ? 60 : 1)) / a.v;
    const path = [];
    let fog = false;
    const N = 40;
    for (let n = 0; n <= N; n++) {
      const q = n / N;
      const t = n === N ? b.t : a.t + (b.t - a.t) * q;
      const ws = satRatio(t, p);
      let w = n === N ? b.w : a.w + (b.w - a.w) * q;
      if (w > ws) {
        if (w > ws * 1.001) fog = true;
        w = ws;
      }
      path.push({
        dryBulb: T(t),
        humidityRatio: w * s.w,
        saturation: ws * s.w,
        relHumidity: Math.min(100, (100 * vaporOf(w, p)) / pws(t)),
        enthalpy: enthalpy(t, w, us),
      });
    }
    return {
      ...none,
      enthalpy: a.h,
      process: describe(a, b) + (fog ? ', through saturation' : ''),
      heatChange: dh,
      sensibleHeat: qs,
      latentHeat: ql,
      sensibleRatio:
        shr !== null && shr >= -1e-9 && shr <= 1 + 1e-9 ? Math.min(1, Math.max(0, shr)) : null,
      moistureChange: dw * s.w,
      totalLoad: m === null ? null : (m * dh) / (us ? 1 : 3600) + 0,
      waterRate: m === null ? null : m * dw + 0,
      states: [row('Start', a), row('End', b)],
      path,
    };
  },
  checks: {
    'Dew point ≤ wet bulb ≤ dry bulb': (o) =>
      o.states.every(
        (r) =>
          r.wetBulb <= r.dryBulb + 1e-6 && (r.dewPoint === null || r.dewPoint <= r.wetBulb + 1e-4),
      ),
    'Sensible and latent heat add up': (o) =>
      o.heatChange === null ||
      Math.abs((o.sensibleHeat ?? 0) + (o.latentHeat ?? 0) - o.heatChange) < 1e-6,
  },
  probes: [
    { dryBulb: 60, humidity: 1, endDryBulb: -40, endHumidity: 1, altitude: 5000 },
    { dryBulb: -40, humidity: 100, endDryBulb: 60, endHumidity: 100, pressure: 50 },
    { known: 'wet', dryBulb: 6, wetBulb: 0, endDryBulb: 0, endWetBulb: -0.5 },
    { known: 'dew', dryBulb: 60, dewPoint: -80, endDryBulb: 60, endDewPoint: 60 },
    { units: 'us', dryBulb: 140, humidity: 100, endDryBulb: -40, endHumidity: 1 },
  ],
  examples: [
    {
      title: 'Cooling and dehumidifying outdoor air',
      inputs: { dryBulb: 32, humidity: 60, endDryBulb: 13, endHumidity: 90, airflow: 3600 },
      outputs: {
        enthalpy: 78.3664,
        process: 'Cooling and dehumidifying',
        heatChange: -44.1124,
        sensibleHeat: -19.7513,
        latentHeat: -24.3611,
        sensibleRatio: 0.4477,
        moistureChange: -9.6473,
        totalLoad: -49.5913,
        waterRate: -39.0438,
        states: [
          { wetBulb: 25.5548, dewPoint: 23.2608, humidityRatio: 18.0332 },
          { wetBulb: 12.0691, dewPoint: 11.3997, humidityRatio: 8.3859 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Room air at 25 °C and 50%',
      inputs: { mode: 'single', dryBulb: 25, humidity: 50 },
      outputs: {
        enthalpy: 50.322,
        wetBulbTemp: 17.8893,
        dewPointTemp: 13.864,
        humidityRatio: 9.881,
        specificVolume: 0.858,
        states: [{ density: 1.177 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Coil readings from a psychrometer',
      inputs: {
        known: 'wet',
        dryBulb: 30,
        wetBulb: 22,
        endDryBulb: 14,
        endWetBulb: 12,
        airflow: 3000,
      },
      outputs: {
        enthalpy: 64.193,
        heatChange: -30.1336,
        sensibleRatio: 0.5473,
        totalLoad: -28.6281,
        states: [{ relHumidity: 49.9734, dewPoint: 18.4381 }, { relHumidity: 79.5435 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Cooling coil in Denver',
      inputs: {
        known: 'dew',
        dryBulb: 28,
        dewPoint: 20,
        endDryBulb: 14,
        endDewPoint: 10,
        airflow: 1800,
        altitude: 1600,
      },
      outputs: {
        heatChange: -36.3759,
        latentHeat: -21.8254,
        totalLoad: -17.0817,
        states: [
          { relHumidity: 61.837, wetBulb: 22.0733, pressure: 83.5235 },
          { relHumidity: 76.8136, wetBulb: 11.5387 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Sensible cooling of dry air',
      inputs: { known: 'ratio', dryBulb: 35, ratio: 8, endDryBulb: 22, endRatio: 8, airflow: 5000 },
      outputs: {
        process: 'Sensible cooling',
        heatChange: -13.2714,
        sensibleRatio: 1,
        totalLoad: -20.847,
        states: [{ relHumidity: 22.8646 }, { relHumidity: 48.654 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Heating winter air in Denver',
      inputs: {
        known: 'dew',
        dryBulb: -10,
        dewPoint: -15,
        endDryBulb: 22,
        endDewPoint: -15,
        airflow: 1800,
        altitude: 1600,
      },
      outputs: {
        process: 'Sensible heating',
        heatChange: 32.2654,
        sensibleRatio: 1,
        totalLoad: 17.8035,
        states: [
          { relHumidity: 63.6009, wetBulb: -11.3629, pressure: 83.5235 },
          { relHumidity: 6.2501, wetBulb: 6.7488 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Evaporative cooler in dry heat',
      inputs: {
        known: 'ratio',
        dryBulb: 38,
        ratio: 8,
        endDryBulb: 26,
        endRatio: 12.8,
        airflow: 5000,
      },
      outputs: {
        process: 'Evaporative cooling',
        sensibleHeat: -12.2506,
        latentHeat: 12.2369,
        sensibleRatio: null,
        waterRate: 26.882,
      },
      tolerance: 0.001,
    },
    {
      title: 'Cooling coil in US units',
      inputs: {
        units: 'us',
        known: 'wet',
        dryBulb: 95,
        wetBulb: 75,
        endDryBulb: 55,
        endWetBulb: 54,
        airflow: 2000,
      },
      outputs: {
        enthalpy: 38.316,
        heatChange: -15.748,
        sensibleHeat: -9.85,
        moistureChange: -38.04,
        waterRate: -45.6,
        states: [
          { relHumidity: 39.82, dewPoint: 66.76, specificVolume: 14.3 },
          { relHumidity: 93.95, dewPoint: 53.29 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Iced wet bulb below freezing',
      inputs: { mode: 'single', known: 'wet', dryBulb: -5, wetBulb: -7 },
      outputs: { relHumidity: 55.4518, dewPointTemp: -11.7243, enthalpy: -1.6151 },
      tolerance: 0.001,
    },
  ],
});

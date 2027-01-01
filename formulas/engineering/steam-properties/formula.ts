import { check, defineFormula, f } from 'formulast';
import { K0, maybe, need, only, opt, out } from '../_shared/fields';
import { liquid, vapor } from '../_shared/if97';
import { IF97_SOURCE, psat, tsat } from '../_shared/water';

const BTU = 2.326; // kJ/kg per Btu/lb
const PSI = 0.006894757293168; // MPa

export default defineFormula({
  title: 'Steam properties',
  summary:
    'Gives saturation temperature, pressure, enthalpy, and other properties of water and steam.',
  about:
    'Evaluates the IAPWS-IF97 industrial formulation behind modern steam tables. Pressures are absolute, so add atmospheric pressure to a gauge reading. Quality is the mass fraction that is vapor in a wet mixture. Enthalpy and entropy are measured from the IF97 datum, where the internal energy and entropy of saturated liquid are zero at the triple point. Coverage runs to 350 °C and 16.5 MPa on the saturation line and to 800 °C for superheated steam at up to 16.5 MPa, which spans most boilers and process plant but stops short of the critical region.',
  tags: [
    'steam table',
    'steam properties',
    'saturated steam',
    'superheated steam',
    'enthalpy',
    'boiling point',
    'latent heat',
    'iapws',
    'thermodynamics',
    'what temperature does water boil',
  ],
  equation:
    'IAPWS-IF97 equations for regions 1, 2, and 4\nwet steam: h = hf + x (hg − hf), likewise s and v\nρ = 1 ÷ v\nu = h − p v',
  sources: [IF97_SOURCE],
  inputs: {
    given: f.choice({
      label: 'Known',
      options: {
        pressure: 'Saturation pressure',
        temperature: 'Saturation temperature',
        both: 'Pressure and temperature',
      },
      default: 'pressure',
    }),
    pressure: only({ given: ['pressure', 'both'] }, 'Absolute pressure', 'bar', 0.0062, 165, {
      help: '1 bar = 100 kPa. Atmospheric pressure is 1.01325 bar.',
    }),
    temperature: only({ given: ['temperature', 'both'] }, 'Temperature', '°C', 0.01, 800),
    quality: f.percent({
      label: 'Steam quality',
      min: 0,
      max: 100,
      default: 100,
      when: { given: ['pressure', 'temperature'] },
      help: '100% is dry saturated steam, 0% saturated liquid.',
    }),
    flow: opt('Mass flow', 'kg/h', 0.001, 1e9, {
      advanced: true,
      when: { given: ['pressure', 'temperature'] },
      help: 'Optional. Adds the heat released in condensing to saturated liquid.',
    }),
  },
  headline: { given: { temperature: 'p', both: 'h' } },
  outputs: {
    t: out('Temperature', '°C', { decimals: 2 }),
    p: out('Absolute pressure', 'bar'),
    phase: f.text({ label: 'State' }),
    h: out('Specific enthalpy', 'kJ/kg', { decimals: 1 }),
    s: out('Specific entropy', 'kJ/kg·K', { decimals: 4 }),
    v: out('Specific volume', 'm³/kg'),
    rho: out('Density', 'kg/m³'),
    u: out('Specific internal energy', 'kJ/kg', { decimals: 1 }),
    cp: maybe('Specific heat cp', 'kJ/kg·K', { decimals: 3 }),
    hf: maybe('Saturated liquid enthalpy hf', 'kJ/kg', { decimals: 1 }),
    hfg: maybe('Latent heat hfg', 'kJ/kg', { decimals: 1 }),
    hg: maybe('Saturated vapor enthalpy hg', 'kJ/kg', { decimals: 1 }),
    offset: maybe('Superheat (+) or subcooling (−)', 'K', { decimals: 1 }),
    duty: maybe('Heat released on condensing', 'kW'),
    tf: out('Temperature in °F', '°F', { decimals: 1 }),
    imperial: f.text({ label: 'In US units' }),
  },
  compute: ({ given, pressure, temperature, quality, flow }) => {
    let T: number;
    let P: number;
    if (given === 'pressure') {
      P = need(pressure, 'pressure', 'the pressure') / 10;
      T = tsat(P);
    } else if (given === 'temperature') {
      const c = need(temperature, 'temperature', 'the temperature');
      check(
        c <= 350,
        'Saturation properties here stop at 350 °C. Enter 350 °C or less.',
        'temperature',
      );
      T = c + K0;
      P = psat(T);
    } else {
      P = need(pressure, 'pressure', 'the pressure') / 10;
      T = need(temperature, 'temperature', 'the temperature') + K0;
    }
    const Ts = tsat(P);
    const l = liquid(Ts, P);
    const g = vapor(Ts, P);
    let st: { v: number; h: number; s: number; cp: number | null };
    let phase: string;
    let duty: number | null = null;
    if (given === 'both') {
      st = T < Ts ? liquid(T, P) : vapor(T, P);
      phase = T < Ts ? 'Compressed liquid' : 'Superheated steam';
    } else {
      const x = quality / 100;
      const mix = (k: 'v' | 'h' | 's') => l[k] + x * (g[k] - l[k]);
      st = { v: mix('v'), h: mix('h'), s: mix('s'), cp: x === 0 ? l.cp : x === 1 ? g.cp : null };
      phase = x === 1 ? 'Dry saturated steam' : x === 0 ? 'Saturated liquid' : 'Wet steam';
      if (flow !== null) duty = ((st.h - l.h) * flow) / 3600;
    }
    const sat = given !== 'both';
    const c = T - K0;
    return {
      t: c,
      p: P * 10,
      phase,
      h: st.h,
      s: st.s,
      v: st.v,
      rho: 1 / st.v,
      u: st.h - P * 1000 * st.v,
      cp: st.cp,
      hf: sat ? l.h : null,
      hfg: sat ? g.h - l.h : null,
      hg: sat ? g.h : null,
      offset: sat ? null : T - Ts,
      duty,
      tf: c * 1.8 + 32,
      imperial: `${(P / PSI).toPrecision(5)} psia, ${(st.h / BTU).toFixed(1)} Btu/lb`,
    };
  },
  examples: [
    {
      title: 'Saturated steam at 10 bar',
      inputs: { pressure: 10, flow: 1000 },
      outputs: { t: 179.885632, h: 2777.11954, hfg: 2014.43669, v: 0.194348884, duty: 559.565748 },
    },
    {
      title: 'Boiling at one atmosphere',
      inputs: { pressure: 1.01325 },
      outputs: { t: 99.974, hf: 419.0, hg: 2675.6, hfg: 2256.5 },
      tolerance: 0.15,
    },
    {
      title: 'Wet steam at 150 °C',
      inputs: { given: 'temperature', temperature: 150, quality: 90 },
      outputs: { p: 4.76101381, h: 2534.55238, s: 6.33752521, phase: 'Wet steam' },
    },
    {
      title: 'Superheated steam at 30 bar',
      inputs: { given: 'both', pressure: 30, temperature: 426.85 },
      outputs: { h: 3292.46275, s: 7.01196203, cp: 2.25946808, rho: 9.61770007 },
    },
    {
      title: 'Compressed water at 30 bar',
      inputs: { given: 'both', pressure: 30, temperature: 26.85 },
      // IAPWS R7-97 Table 5
      outputs: { v: 0.00100215168, h: 115.331273, s: 0.392294792, cp: 4.17301218 },
      tolerance: 1e-6,
    },
    {
      title: 'Low-pressure steam at 700 K',
      inputs: { given: 'both', pressure: 0.035, temperature: 426.85 },
      // IAPWS R7-97 Table 15
      outputs: { v: 92.3015898, h: 3335.68375, s: 10.1749996, cp: 2.08141274 },
      tolerance: 1e-5,
    },
  ],
  refusals: [{ inputs: { given: 'temperature', temperature: 400 }, message: '350' }],
});

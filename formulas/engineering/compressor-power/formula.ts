import { check, defineFormula, f } from 'formulast';
import { K0, num, out, R_GAS } from '../_shared/fields';
import { gasInputs, gasOf } from '../_shared/gases';

export default defineFormula({
  title: 'Compressor power',
  summary: 'Estimates the shaft power and discharge temperature for compressing a gas.',
  about:
    'Treats the gas as ideal with a constant heat capacity ratio, corrected by one average compressibility factor. Stages split the pressure ratio equally, and intercoolers return the gas to suction temperature between them. Isentropic efficiency is typically 70 to 85% for industrial machines; all of the lost work is taken to heat the gas. Flow is given at normal conditions of 0 °C and 1.01325 bar. Near the critical point or at very high pressure, use real-gas properties. Mechanical and motor losses come on top.',
  tags: [
    'compressor power',
    'gas compression',
    'isentropic',
    'discharge temperature',
    'compression ratio',
    'multistage compressor',
    'compressed air',
    'thermodynamics',
    'how much power to compress air',
  ],
  equation:
    'r = (p₂ ÷ p₁)^(1/N)\nw = Z R T₁ ÷ M × k/(k − 1) × (r^((k − 1)/k) − 1)\nP = N ṁ w ÷ η\nT₂ = T₁ (1 + (r^((k − 1)/k) − 1) ÷ η)\nisothermal w = Z R T₁ ÷ M × ln(p₂/p₁)',
  sources: [
    { title: 'GPSA Engineering Data Book, section 13, compressors and expanders' },
    { title: 'Çengel and Boles, Thermodynamics: An Engineering Approach, chapter 7' },
  ],
  inputs: {
    ...gasInputs,
    flow: num('Flow at 0 °C, 1 atm', 'Nm³/h', 0.001, 1e8),
    p1: num('Suction pressure, absolute', 'bar', 0.001, 1000),
    p2: num('Discharge pressure, absolute', 'bar', 0.001, 2000),
    t1: num('Suction temperature', '°C', -200, 500, { default: 20 }),
    stages: f.integer({ label: 'Stages with intercooling', min: 1, max: 6, default: 1 }),
    efficiency: f.percent({ label: 'Isentropic efficiency', min: 20, max: 100, default: 75 }),
    z: num('Average compressibility Z', '', 0.2, 2, { default: 1, step: 0.01, advanced: true }),
  },
  outputs: {
    power: out('Gas power', 'kW'),
    t2: out('Discharge temperature', '°C', { decimals: 1 }),
    ideal: out('Isentropic power', 'kW'),
    isothermal: out('Isothermal power', 'kW'),
    ratio: out('Overall pressure ratio', '', { decimals: 3 }),
    stageRatio: out('Pressure ratio per stage', '', { decimals: 3 }),
    idealT: out('Isentropic discharge temperature', '°C', { decimals: 1 }),
    mass: out('Mass flow', 'kg/h'),
    actual: out('Actual inlet flow', 'm³/h'),
    specific: out('Specific work', 'kJ/kg', { decimals: 1 }),
  },
  compute: ({ gas, molar, gamma, flow, p1, p2, t1, stages, efficiency, z }) => {
    check(p2 > p1, 'Discharge pressure must be above suction pressure.', 'p2');
    const { M, k } = gasOf(gas, molar, gamma);
    const T1 = t1 + K0;
    const eta = efficiency / 100;
    const ratio = p2 / p1;
    const r = ratio ** (1 / stages);
    const x = (k - 1) / k;
    const rise = r ** x - 1;
    const rt = (z * R_GAS * T1) / M; // kJ/kg
    const w = (stages * rt * rise) / x;
    const molPerS = (flow * 101325) / (R_GAS * K0) / 3600;
    const mdot = (molPerS * M) / 1000;
    return {
      power: (mdot * w) / eta,
      t2: T1 * (1 + rise / eta) - K0,
      ideal: mdot * w,
      isothermal: mdot * rt * Math.log(ratio),
      ratio,
      stageRatio: r,
      idealT: T1 * (1 + rise) - K0,
      mass: mdot * 3600,
      actual: (flow * z * (T1 / K0) * 1.01325) / p1,
      specific: w / eta,
    };
  },
  examples: [
    {
      title: 'Air to 8 bar in two stages',
      inputs: { flow: 600, p1: 1.01325, p2: 8, stages: 2 },
      outputs: { power: 58.0838421, t2: 154.212553, mass: 775.23082, isothermal: 37.4492327 },
    },
    {
      title: 'Same duty in one stage',
      inputs: { flow: 600, p1: 1.01325, p2: 8 },
      outputs: { power: 68.056016, t2: 334.5099 },
    },
    {
      title: 'Ideal single stage, custom gas',
      inputs: {
        gas: 'custom',
        molar: 28,
        gamma: 1.4,
        flow: 1000,
        p1: 2,
        p2: 6,
        t1: 26.85,
        efficiency: 100,
      },
      outputs: { ideal: 39.8951615, t2: 137.471432 },
    },
  ],
  refusals: [{ inputs: { flow: 100, p1: 5, p2: 4 }, message: 'above suction' }],
});

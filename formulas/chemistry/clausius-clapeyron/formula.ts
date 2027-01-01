import { check, defineFormula, f, steps } from 'formulast';
import { kelvin, missing, R, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Clausius-Clapeyron equation',
  summary:
    'Finds a liquid’s vapor pressure at a new temperature, its boiling point at a new pressure, or its heat of vaporization.',
  about:
    'Start from one known pair of temperature and vapor pressure, such as the normal boiling point at 1 atm. Then give two of the new temperature, the new pressure, and the enthalpy of vaporization. Both pressures must share a unit. The enthalpy is treated as constant and the vapor as an ideal gas, so results are best within a few tens of degrees of the known point and poor near the critical point.',
  tags: [
    'clausius-clapeyron',
    'vapor pressure',
    'boiling point at altitude',
    'enthalpy of vaporization',
    'boiling point pressure',
    'heat of vaporization',
    'vapour pressure',
  ],
  equation: 'ln(P₂ ÷ P₁) = −(ΔHvap ÷ R)·(1/T₂ − 1/T₁)',
  sources: [textbook('10-3-phase-transitions', 'Phase Transitions')],
  solve: { inputs: ['temp2', 'pressure2', 'enthalpy'], count: 2 },
  headline: 'solved',
  inputs: {
    temp1: f.number({ label: 'Known temperature', unit: '°C', min: -250, max: 5000 }),
    pressure1: f.number({
      label: 'Vapor pressure at that temperature',
      min: 1e-12,
      max: 1e12,
      help: 'Any pressure unit, used for both pressures.',
    }),
    temp2: f.optional(f.number({ label: 'New temperature', unit: '°C', min: -250, max: 5000 })),
    pressure2: f.optional(f.number({ label: 'New pressure', min: 1e-12, max: 1e12 })),
    enthalpy: f.optional(
      f.number({
        label: 'Enthalpy of vaporization',
        unit: 'kJ/mol',
        min: 0.01,
        max: 2000,
        help: 'Water 40.7, ethanol 38.6 near their boiling points.',
      }),
    ),
  },
  outputs: {
    p2: f.number({ label: 'New vapor pressure' }),
    t2: f.number({ label: 'New temperature', unit: '°C', decimals: 2 }),
    h: f.number({ label: 'Enthalpy of vaporization', unit: 'kJ/mol', decimals: 2 }),
    ratio: f.number({ label: 'Pressure ratio P₂ ÷ P₁', unit: '×' }),
    solved: f.text({ label: 'Solved for' }),
    curve: f.table({
      label: 'Vapor pressure curve',
      columns: {
        t: f.number({ label: 'Temperature', unit: '°C', decimals: 1 }),
        p: f.number({ label: 'Vapor pressure' }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 't',
    y: ['p'],
    title: 'Vapor pressure against temperature',
  },
  compute: ({ temp1, pressure1: p1, temp2, pressure2, enthalpy }) => {
    const blank = missing(
      { temp2, pressure2, enthalpy },
      'Give exactly two of new temperature, new pressure, and enthalpy.',
    );
    const T1 = kelvin(temp1);
    let T2 = temp2 === null ? 0 : kelvin(temp2);
    let p2 = pressure2 ?? 0;
    let b = enthalpy === null ? 0 : (enthalpy * 1000) / R;
    if (blank === 'pressure2') {
      const l = b * (1 / T1 - 1 / T2);
      check(Math.abs(l) < 600, 'These conditions are too far from the known point.', 'temp2');
      p2 = p1 * Math.exp(l);
    } else if (blank === 'temp2') {
      const inv = 1 / T1 - Math.log(p2 / p1) / b;
      check(inv > 1e-5, 'No reasonable temperature reaches that pressure.', 'pressure2');
      T2 = 1 / inv;
    } else {
      check(T2 !== T1, 'The two temperatures must differ.', 'temp2');
      b = Math.log(p2 / p1) / (1 / T1 - 1 / T2);
      check(b > 0, 'Vapor pressure must rise with temperature.', 'pressure2');
    }
    const lo = Math.min(T1, T2);
    const hi = Math.max(T1, T2);
    const pad = Math.min(Math.max((hi - lo) * 0.25, 5), (5 * lo * lo) / b, lo / 2);
    return {
      p2,
      t2: T2 - 273.15,
      h: (b * R) / 1000,
      ratio: p2 / p1,
      solved: { pressure2: 'p2', temp2: 't2', enthalpy: 'h' }[blank],
      curve: steps(lo - pad, hi + pad, 41).map((T) => ({
        t: T - 273.15,
        p: p1 * Math.exp(b * (1 / T1 - 1 / T)),
      })),
    };
  },
  examples: [
    {
      title: 'Boiling point of water in Denver',
      inputs: { temp1: 100, pressure1: 101.325, pressure2: 83.4, enthalpy: 40.65 },
      outputs: { t2: 94.5365495 },
    },
    {
      title: 'Vapor pressure of ethanol at 50 °C',
      inputs: { temp1: 78.3, pressure1: 760, temp2: 50, enthalpy: 38.6 },
      outputs: { p2: 239.00448 },
    },
    {
      title: 'Enthalpy from two measurements',
      inputs: { temp1: 80, pressure1: 47.4, temp2: 100, pressure2: 101.3 },
      outputs: { h: 41.6058254 },
    },
  ],
  refusals: [{ inputs: { temp1: 20, pressure1: 10, temp2: 40, pressure2: 5 }, message: 'rise' }],
});

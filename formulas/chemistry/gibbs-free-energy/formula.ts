import { defineFormula, f, steps } from 'formulast';
import { celsius, R } from '../_shared/chem';

export default defineFormula({
  title: 'Gibbs free energy',
  summary: 'Finds the Gibbs free energy change and equilibrium constant from enthalpy and entropy.',
  about:
    'A negative Gibbs free energy change means a process is thermodynamically favored under standard conditions. It says nothing about speed. Enthalpy is in kJ/mol and entropy in J/(mol·K), as tables usually list them. Both are held constant as temperature varies, so predictions far from the temperature they were measured at are rough.',
  tags: [
    'gibbs free energy',
    'free energy',
    'spontaneity',
    'enthalpy',
    'entropy',
    'equilibrium constant',
    'thermodynamics',
    'is it spontaneous',
  ],
  equation: 'ΔG = ΔH − T·ΔS\nK = exp(−ΔG ÷ (R·T))\ncrossover T = ΔH ÷ ΔS',
  inputs: {
    enthalpy: f.number({ label: 'Enthalpy change ΔH', unit: 'kJ/mol', min: -1e5, max: 1e5 }),
    entropy: f.number({ label: 'Entropy change ΔS', unit: 'J/(mol·K)', min: -1e5, max: 1e5 }),
    temperature: celsius(),
  },
  outputs: {
    gibbs: f.number({ label: 'Gibbs free energy change ΔG', unit: 'kJ/mol', decimals: 2 }),
    verdict: f.text({ label: 'At this temperature' }),
    pattern: f.text({ label: 'Favored' }),
    crossover: f.optional(f.number({ label: 'Crossover temperature', unit: '°C', decimals: 1 })),
    k: f.optional(f.number({ label: 'Equilibrium constant K' })),
    logK: f.number({ label: 'log₁₀ K', decimals: 2 }),
    curve: f.table({
      label: 'ΔG by temperature',
      columns: {
        t: f.number({ label: 'Temperature', unit: '°C', decimals: 0 }),
        g: f.number({ label: 'ΔG', unit: 'kJ/mol', decimals: 2 }),
      },
    }),
  },
  chart: { type: 'line', table: 'curve', x: 't', y: ['g'], title: 'ΔG against temperature' },
  compute: ({ enthalpy, entropy, temperature }) => {
    const H = enthalpy * 1000;
    const T = temperature + 273.15;
    const g = (t: number) => H - t * entropy;
    const G = g(T);
    const cross = entropy !== 0 && H / entropy > 0 ? H / entropy : null;
    const lnK = -G / (R * T);
    const pattern =
      cross !== null
        ? H > 0
          ? 'Above the crossover temperature'
          : 'Below the crossover temperature'
        : H < 0 || entropy > 0
          ? 'At all temperatures'
          : H === 0 && entropy === 0
            ? 'Neither way'
            : 'At no temperature';
    const hi = Math.max(T * 1.5, cross !== null && cross < 5 * T ? cross * 1.3 : 0, 400);
    const lo = Math.max(1, Math.min(T, cross ?? T) * 0.6);
    return {
      gibbs: G / 1000,
      verdict: Math.abs(G) < 1e-6 ? 'At equilibrium' : G < 0 ? 'Spontaneous' : 'Not spontaneous',
      pattern,
      crossover: cross === null ? null : cross - 273.15,
      k: Math.abs(lnK) < 700 ? Math.exp(lnK) : null,
      logK: lnK / Math.LN10,
      curve: steps(lo, hi, 21).map((t) => ({ t: t - 273.15, g: g(t) / 1000 })),
    };
  },
  examples: [
    {
      title: 'Ice melting at 25 °C',
      inputs: { enthalpy: 6.01, entropy: 22.0, temperature: 25 },
      outputs: { gibbs: -0.5493, crossover: 0.0318, verdict: 'Spontaneous' },
      tolerance: 0.0001,
    },
    {
      title: 'Generic reaction favored when cool',
      inputs: { enthalpy: -92.2, entropy: -198.7 },
      outputs: { gibbs: -32.9576, crossover: 190.866, pattern: 'Below the crossover temperature' },
      tolerance: 0.001,
    },
    {
      title: 'ΔG of −10 kJ/mol',
      inputs: { enthalpy: -10, entropy: 0 },
      outputs: { k: 56.4838, crossover: null, pattern: 'At all temperatures' },
      tolerance: 0.0001,
    },
  ],
});

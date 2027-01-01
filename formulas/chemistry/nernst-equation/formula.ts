import { defineFormula, f, steps } from 'formulast';
import { FARADAY, kelvin, NIST, R, temperature, textbook } from '../_shared/reactions';

export default defineFormula({
  title: 'Nernst equation',
  summary: 'Finds the voltage of an electrochemical cell under nonstandard conditions.',
  about:
    'The standard cell potential holds when every species is at unit activity. The Nernst equation corrects it for the actual reaction quotient Q, built like an equilibrium constant from products over reactants. A positive cell potential means the reaction runs forward as written. For a concentration cell, set the standard potential to zero. Concentrations stand in for activities only in dilute solutions, and the standard potential itself drifts with temperature.',
  tags: [
    'nernst equation',
    'cell potential',
    'electrochemistry',
    'galvanic cell',
    'cell voltage',
    'emf',
    'concentration cell',
    'redox',
  ],
  equation: 'E = E° − (R·T ÷ (n·F))·ln Q\nΔG = −n·F·E\nln K = n·F·E° ÷ (R·T)',
  sources: [
    textbook(
      '17-4-potential-free-energy-and-equilibrium',
      'Potential, Free Energy, and Equilibrium',
    ),
    NIST,
  ],
  inputs: {
    standard: f.number({ label: 'Standard cell potential E°', unit: 'V', min: -10, max: 10 }),
    electrons: f.integer({ label: 'Electrons transferred (n)', min: 1, max: 100 }),
    q: f.number({
      label: 'Reaction quotient Q',
      min: 1e-100,
      max: 1e100,
      help: 'Products over reactants, each raised to its coefficient.',
    }),
    temperature: temperature('Temperature', 25, -100, 1500),
  },
  outputs: {
    potential: f.number({ label: 'Cell potential E', unit: 'V', decimals: 4 }),
    verdict: f.text({ label: 'Direction' }),
    shift: f.number({ label: 'Shift from E°', unit: 'mV', decimals: 1 }),
    slope: f.number({ label: 'Change per tenfold rise in Q', unit: 'mV', decimals: 2 }),
    gibbs: f.number({ label: 'Free energy change ΔG', unit: 'kJ/mol', decimals: 2 }),
    gibbs0: f.number({ label: 'Standard free energy change ΔG°', unit: 'kJ/mol', decimals: 2 }),
    k: f.optional(f.number({ label: 'Equilibrium constant K' })),
    logK: f.number({ label: 'log₁₀ K', decimals: 2 }),
    curve: f.table({
      label: 'Potential against Q',
      columns: {
        logQ: f.number({ label: 'log₁₀ Q', decimals: 1 }),
        e: f.number({ label: 'E', unit: 'V', decimals: 4 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'logQ',
    y: ['e'],
    title: 'Cell potential against log₁₀ Q',
    scale: 'fit',
  },
  compute: ({ standard, electrons: n, q, temperature: tc }) => {
    const s = (R * kelvin(tc)) / (n * FARADAY);
    const shift = -s * Math.log(q);
    const e = standard + shift;
    const lnK = standard / s;
    const lq = Math.log10(q);
    return {
      potential: e,
      verdict:
        Math.abs(e) < 1e-9
          ? 'At equilibrium'
          : e > 0
            ? 'Spontaneous as written'
            : 'Runs in reverse',
      shift: shift * 1000,
      slope: -s * Math.LN10 * 1000,
      gibbs: (-n * FARADAY * e) / 1000,
      gibbs0: (-n * FARADAY * standard) / 1000,
      k: Math.abs(lnK) < 700 ? Math.exp(lnK) : null,
      logK: lnK / Math.LN10,
      curve: steps(lq - 5, lq + 5, 21).map((x) => ({ logQ: x, e: standard - s * Math.LN10 * x })),
    };
  },
  examples: [
    {
      title: 'Zinc–copper cell',
      inputs: { standard: 1.1, electrons: 2, q: 20 },
      outputs: { potential: 1.06151596, gibbs: -204.841439, logK: 37.1876975 },
    },
    {
      title: 'Standard conditions',
      inputs: { standard: 0.46, electrons: 1, q: 1 },
      outputs: { potential: 0.46, slope: -59.1593497, k: 59649866.5 },
    },
    {
      title: 'Concentration cell',
      inputs: { standard: 0, electrons: 2, q: 0.01 },
      outputs: { potential: 0.0591593497, k: 1 },
    },
    {
      title: 'Warm cell running backward',
      inputs: { standard: 0.05, electrons: 1, q: 1000, temperature: 60 },
      outputs: { potential: -0.148312299, verdict: 'Runs in reverse' },
    },
  ],
});

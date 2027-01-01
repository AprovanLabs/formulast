import { check, defineFormula, f } from 'formulast';
import { circle, K0, num, out, R_GAS } from '../_shared/fields';
import { gasInputs, gasOf } from '../_shared/gases';

export default defineFormula({
  title: 'Choked gas flow',
  summary: 'Finds the mass flow of gas through a nozzle or orifice, in choked or subsonic flow.',
  about:
    'Gas accelerates through a restriction as the downstream pressure falls. Once the pressure ratio drops below a critical value, about 0.53 for air, the throat reaches the speed of sound and lowering the downstream pressure further adds no flow. The calculation assumes isentropic flow of an ideal gas from rest, scaled by a discharge coefficient: near 0.98 for a smooth nozzle and around 0.6 to 0.85 for a sharp-edged orifice. Long pipes, valves with pressure recovery, and real gases at high pressure behave differently.',
  tags: [
    'choked flow',
    'critical flow',
    'sonic flow',
    'compressible flow',
    'nozzle',
    'gas leak rate',
    'isentropic flow',
    'orifice gas flow',
    'gas flow through a hole',
  ],
  caution:
    'An estimate for ideal gas. Size pressure relief devices to the applicable code with certified coefficients.',
  equation:
    'r* = (2 ÷ (k + 1))^(k/(k − 1))\nchoked: ṁ = Cd A p₀ √(k M ÷ (R T₀)) × (2 ÷ (k + 1))^((k + 1)/(2(k − 1)))\nsubsonic: ṁ = Cd A p₀ √(2k M ÷ ((k − 1) R T₀) × (r^(2/k) − r^((k + 1)/k)))\nr = p₂ ÷ p₀',
  sources: [
    {
      title: 'NASA Glenn Research Center, Mass Flow Choking',
      url: 'https://www.grc.nasa.gov/www/k-12/airplane/mflchk.html',
    },
    { title: 'Anderson, Modern Compressible Flow, chapter 3' },
  ],
  inputs: {
    ...gasInputs,
    diameter: num('Throat diameter', 'mm', 0.01, 5000),
    p0: num('Upstream pressure, absolute', 'bar', 0.001, 2000),
    p2: num('Downstream pressure, absolute', 'bar', 0, 2000, { default: 1.01325 }),
    t0: num('Upstream temperature', '°C', -200, 2000, { default: 20 }),
    cd: num('Discharge coefficient', '', 0.1, 1, { default: 0.98, step: 0.01 }),
  },
  outputs: {
    mass: out('Mass flow', 'kg/h'),
    regime: f.text({ label: 'Flow regime' }),
    normal: out('Flow at 0 °C, 1 atm', 'Nm³/h'),
    massS: out('Mass flow per second', 'kg/s'),
    ratio: out('Pressure ratio p₂/p₀', '', { decimals: 4 }),
    critical: out('Critical pressure ratio', '', { decimals: 4 }),
    mach: out('Throat Mach number', '', { decimals: 3 }),
    velocity: out('Throat velocity', 'm/s', { decimals: 1 }),
    throatP: out('Throat pressure, absolute', 'bar', { decimals: 3 }),
    throatT: out('Throat temperature', '°C', { decimals: 1 }),
    curve: f.table({
      label: 'Flow against downstream pressure',
      columns: {
        p: out('Downstream pressure', 'bar', { decimals: 2 }),
        m: out('Mass flow', 'kg/h'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'p',
    y: ['m'],
    title: 'Flow against downstream pressure',
  },
  compute: ({ gas, molar, gamma, diameter, p0, p2, t0, cd }) => {
    check(p2 < p0, 'Downstream pressure must be below upstream pressure.', 'p2');
    const { M, k } = gasOf(gas, molar, gamma);
    const R = (R_GAS * 1000) / M;
    const T0 = t0 + K0;
    const P0 = p0 * 1e5;
    const scale = cd * circle(diameter / 1000) * P0;
    const rc = (2 / (k + 1)) ** (k / (k - 1));
    const flowAt = (r: number) =>
      r <= rc
        ? scale * Math.sqrt(k / (R * T0)) * (2 / (k + 1)) ** ((k + 1) / (2 * (k - 1)))
        : scale *
          Math.sqrt(
            ((2 * k) / ((k - 1) * R * T0)) * Math.max(0, r ** (2 / k) - r ** ((k + 1) / k)),
          );
    const r = p2 / p0;
    const choked = r <= rc;
    const rt = Math.max(r, rc);
    const m = flowAt(r);
    const mach = choked ? 1 : Math.sqrt((2 / (k - 1)) * (rt ** (-(k - 1) / k) - 1));
    const Tt = T0 * rt ** ((k - 1) / k);
    return {
      mass: m * 3600,
      regime: choked ? 'Choked (sonic at the throat)' : 'Subsonic',
      normal: ((m * 3600 * 1000) / M) * ((R_GAS * K0) / 101325),
      massS: m,
      ratio: r,
      critical: rc,
      mach,
      velocity: mach * Math.sqrt(k * R * Tt),
      throatP: rt * p0,
      throatT: Tt - K0,
      curve: Array.from({ length: 51 }, (_, j) => ({ p: (p0 * j) / 50, m: flowAt(j / 50) * 3600 })),
    };
  },
  examples: [
    {
      title: 'Compressed air through a 5 mm nozzle',
      inputs: { diameter: 5, p0: 7 },
      outputs: {
        mass: 114.449533,
        regime: 'Choked (sonic at the throat)',
        critical: 0.5282818,
        velocity: 313.35466,
      },
      tolerance: 0.001,
    },
    {
      title: 'Subsonic air flow',
      inputs: { diameter: 20, p0: 1.25, p2: 1, cd: 1 },
      outputs: { mass: 273.212135, regime: 'Subsonic', mach: 0.573722748 },
    },
    {
      title: 'Helium leak through a 1 mm hole',
      inputs: { gas: 'helium', diameter: 1, p0: 20, cd: 0.7 },
      outputs: { mass: 3.68387537, normal: 20.6291586 },
    },
    {
      title: 'Custom gas venting to vacuum',
      inputs: { gas: 'custom', molar: 18, gamma: 1.33, diameter: 10, p0: 3, p2: 0, t0: 200, cd: 1 },
      outputs: { mass: 122.041793, throatT: 132.987339 },
    },
  ],
  refusals: [{ inputs: { diameter: 5, p0: 2, p2: 3 }, message: 'below upstream' }],
});

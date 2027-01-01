import { check, defineFormula, f } from 'formulast';
import { asked, kelvin, need, R_BAR, textbook } from '../_shared/reactions';

// Critical temperature (K) and pressure (bar).
const GASES = {
  co2: ['Carbon dioxide', 304.13, 73.77],
  n2: ['Nitrogen', 126.19, 33.96],
  o2: ['Oxygen', 154.58, 50.43],
  ch4: ['Methane', 190.56, 45.99],
  h2: ['Hydrogen', 33.15, 12.96],
  he: ['Helium', 5.195, 2.276],
  ar: ['Argon', 150.69, 48.63],
  nh3: ['Ammonia', 405.4, 113.5],
  propane: ['Propane', 369.89, 42.51],
  water: ['Water vapor', 647.1, 220.64],
} as const;
type Gas = keyof typeof GASES | 'custom';

/** Real roots of x³ + A·x² + B·x + C = 0, ascending. */
function cubic(A: number, B: number, C: number): number[] {
  const p = B - (A * A) / 3;
  const q = (2 * A ** 3) / 27 - (A * B) / 3 + C;
  const off = -A / 3;
  const disc = (q * q) / 4 + p ** 3 / 27;
  let roots: number[];
  if (disc > 0) {
    const s = Math.sqrt(disc);
    roots = [Math.cbrt(-q / 2 + s) + Math.cbrt(-q / 2 - s) + off];
  } else {
    const r = 2 * Math.sqrt(-p / 3);
    const th = Math.acos(Math.max(-1, Math.min(1, (3 * q) / (p * r))));
    roots = [0, 1, 2].map((k) => r * Math.cos((th - 2 * Math.PI * k) / 3) + off);
  }
  return roots
    .map((x) => {
      for (let i = 0; i < 4; i++) {
        const d = 3 * x * x + 2 * A * x + B;
        if (d !== 0) x -= (((x + A) * x + B) * x + C) / d;
      }
      return x;
    })
    .sort((u, v) => u - v);
}

export default defineFormula({
  title: 'Van der Waals gas',
  summary: 'Finds the pressure or volume of a real gas and how far it departs from ideal behavior.',
  about:
    'The van der Waals equation corrects the ideal gas law for the attraction between molecules (a) and the space they take up (b). The compressibility factor Z is 1 for an ideal gas. Preset constants are derived from each gas’s critical point. Below the critical temperature the equation can give both a liquid and a vapor volume; the more stable one is reported. Expect qualitative trends and fair numbers at moderate pressure, with larger errors for dense gases and liquids.',
  tags: [
    'van der waals',
    'real gas',
    'compressibility factor',
    'non-ideal gas',
    'z factor',
    'equation of state',
    'van der waals equation',
  ],
  equation:
    '(P + a·n²/V²)·(V − n·b) = n·R·T\nZ = P·V ÷ (n·R·T)\na = 27·R²·Tc² ÷ (64·Pc), b = R·Tc ÷ (8·Pc)',
  sources: [
    textbook('9-6-non-ideal-gas-behavior', 'Non-Ideal Gas Behavior'),
    {
      title: 'NIST Chemistry WebBook, thermophysical properties of fluid systems',
      url: 'https://webbook.nist.gov/chemistry/fluid/',
    },
  ],
  headline: { find: { volume: 'v' } },
  inputs: {
    gas: f.choice<Gas>({
      label: 'Gas',
      default: 'co2',
      options: {
        ...Object.fromEntries(Object.entries(GASES).map(([k, v]) => [k, v[0]])),
        custom: 'Custom constants',
      } as Record<Gas, string>,
    }),
    a: asked('Constant a', 'L²·bar/mol²', 0, 200, { gas: 'custom' }),
    b: asked('Constant b', 'L/mol', 0.001, 2, { gas: 'custom' }),
    find: f.choice({
      label: 'Find',
      default: 'pressure',
      options: { pressure: 'Pressure', volume: 'Volume' },
    }),
    moles: f.number({ label: 'Amount of gas', unit: 'mol', min: 1e-6, max: 1e9, default: 1 }),
    temperature: f.number({ label: 'Temperature', unit: '°C', min: -272, max: 5000 }),
    volume: asked('Volume', 'L', 1e-6, 1e12, { find: 'pressure' }),
    pressure: asked('Pressure', 'bar', 1e-6, 1e5, { find: 'volume' }),
  },
  outputs: {
    p: f.number({ label: 'Pressure', unit: 'bar' }),
    v: f.number({ label: 'Volume', unit: 'L' }),
    z: f.number({ label: 'Compressibility factor Z', decimals: 4 }),
    ideal: f.number({
      label: 'Ideal gas pressure',
      unit: 'bar',
      follows: { find: { volume: { label: 'Ideal gas volume', unit: 'L' } } },
    }),
    deviation: f.percent({ label: 'Difference from ideal', decimals: 2 }),
    state: f.text({ label: 'Region' }),
    constA: f.number({ label: 'Constant a', unit: 'L²·bar/mol²' }),
    constB: f.number({ label: 'Constant b', unit: 'L/mol' }),
    critical: f.number({ label: 'Critical temperature', unit: '°C', decimals: 1 }),
  },
  compute: (i) => {
    let a: number, b: number;
    if (i.gas === 'custom') {
      a = need(i.a, 'a', 'constant a');
      b = need(i.b, 'b', 'constant b');
    } else {
      const [, Tc, Pc] = GASES[i.gas];
      a = (27 * (R_BAR * Tc) ** 2) / (64 * Pc);
      b = (R_BAR * Tc) / (8 * Pc);
    }
    const T = kelvin(i.temperature);
    const RT = R_BAR * T;
    const Tc = (8 * a) / (27 * R_BAR * b);
    let P: number, vm: number, ideal: number;
    let state = T >= Tc ? 'Above the critical temperature' : 'Below the critical temperature';
    if (i.find === 'pressure') {
      vm = need(i.volume, 'volume', 'the volume') / i.moles;
      check(
        vm > b,
        'That volume is smaller than the space the molecules themselves take up.',
        'volume',
      );
      P = RT / (vm - b) - a / (vm * vm);
      check(
        P > 0,
        'The equation gives no positive pressure here. The substance would be a liquid or condensing.',
        'volume',
      );
      ideal = RT / vm;
      if (T < Tc && RT / (vm - b) ** 2 < (2 * a) / vm ** 3)
        state = 'Unstable: liquid and vapor would coexist';
    } else {
      P = need(i.pressure, 'pressure', 'the pressure');
      ideal = RT / P;
      const roots = cubic(-(b + RT / P), a / P, (-a * b) / P).filter((r) => r > b);
      check(roots.length > 0, 'No volume found for these conditions.');
      vm = roots[roots.length - 1];
      if (roots.length === 3) {
        const lo = roots[0];
        // Gibbs energy of vapor minus liquid along the isotherm.
        const dg = -RT * Math.log((vm - b) / (lo - b)) - a * (1 / vm - 1 / lo) + P * (vm - lo);
        if (dg > 0) vm = lo;
        state = dg > 0 ? 'Liquid-like root' : 'Vapor root';
      }
    }
    const real = i.find === 'pressure' ? P : vm;
    return {
      p: P,
      v: vm * i.moles,
      z: (P * vm) / RT,
      ideal: i.find === 'pressure' ? ideal : ideal * i.moles,
      deviation: (100 * (real - ideal)) / ideal,
      state,
      constA: a,
      constB: b,
      critical: Tc - 273.15,
    };
  },
  examples: [
    {
      title: 'Compressed carbon dioxide',
      inputs: { moles: 1, temperature: 50, volume: 0.5 },
      outputs: { p: 44.1460412, z: 0.821529993 },
    },
    {
      title: 'Nitrogen at 200 bar',
      inputs: { gas: 'n2', find: 'volume', moles: 2, temperature: 25, pressure: 200 },
      outputs: { v: 0.249437914 },
    },
    {
      title: 'Custom constants',
      inputs: { gas: 'custom', a: 3.64, b: 0.04267, moles: 1, temperature: 26.85, volume: 1 },
      outputs: { p: 22.4151616 },
    },
    {
      title: 'Condensed below the critical point',
      inputs: { gas: 'custom', a: 5.5, b: 0.03, find: 'volume', temperature: 176.85, pressure: 60 },
      outputs: { v: 0.0414999108, state: 'Liquid-like root' },
    },
    {
      title: 'Vapor below the critical point',
      inputs: { gas: 'custom', a: 5.5, b: 0.03, find: 'volume', temperature: 176.85, pressure: 40 },
      outputs: { v: 0.799934299, state: 'Vapor root' },
    },
  ],
  refusals: [{ inputs: { temperature: 25, volume: 0.01 }, message: 'smaller' }],
});

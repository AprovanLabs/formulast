import { check, defineFormula, degrees, f } from 'formulast';

export default defineFormula({
  title: 'RLC impedance',
  summary:
    'Calculates the impedance and phase angle of a series or parallel RLC circuit at a frequency.',
  about:
    'Impedance combines resistance with the reactance of inductors and capacitors, which changes with frequency. A positive phase angle means the circuit looks inductive and current lags voltage; a negative one means it looks capacitive. Leave out the inductor or the capacitor for an RC or RL circuit. Parts are ideal. In the parallel circuit all three sit side by side, so a real coil’s winding resistance is not modeled as a separate branch. The chart sweeps past your frequency, and past resonance when that is nearby.',
  tags: [
    'impedance',
    'rlc circuit',
    'reactance',
    'phase angle',
    'inductive reactance',
    'capacitive reactance',
    'ac circuit',
    'admittance',
    'how to calculate impedance',
  ],
  equation:
    'XL = 2πfL; XC = 1 ÷ (2πfC)\nseries: Z = R + j(XL − XC)\nparallel: 1/Z = 1/R + j(1/XC − 1/XL)\n|Z| = √(R² + X²); φ = atan(X ÷ R)\nf₀ = 1 ÷ (2π√(LC))',
  inputs: {
    wiring: f.choice({
      label: 'Wiring',
      default: 'series',
      options: { series: 'Series', parallel: 'Parallel' },
    }),
    resistance: f.number({ label: 'Resistance', unit: 'Ω', min: 0.001, max: 1e9 }),
    inductance: f.optional(
      f.number({ label: 'Inductance', unit: 'mH', min: 1e-6, max: 1e7, help: 'Blank for none.' }),
    ),
    capacitance: f.optional(
      f.number({ label: 'Capacitance', unit: 'µF', min: 1e-6, max: 1e7, help: 'Blank for none.' }),
    ),
    frequency: f.number({ label: 'Frequency', unit: 'Hz', min: 0.01, max: 1e10 }),
    voltage: f.optional(
      f.number({
        label: 'Supply voltage (RMS)',
        unit: 'V',
        min: 0,
        max: 1e6,
        help: 'Optional. Shows current and power.',
      }),
    ),
  },
  outputs: {
    impedance: f.number({ label: 'Impedance', unit: 'Ω' }),
    phase: f.number({ label: 'Phase angle', unit: '°', decimals: 2 }),
    behavior: f.text({ label: 'Behavior' }),
    real: f.number({ label: 'Resistive part', unit: 'Ω' }),
    imag: f.number({ label: 'Reactive part', unit: 'Ω' }),
    xl: f.optional(f.number({ label: 'Inductive reactance', unit: 'Ω' })),
    xc: f.optional(f.number({ label: 'Capacitive reactance', unit: 'Ω' })),
    factor: f.number({ label: 'Power factor', decimals: 3 }),
    resonance: f.optional(f.number({ label: 'Resonant frequency', unit: 'Hz' })),
    current: f.optional(f.number({ label: 'Current', unit: 'A' })),
    power: f.optional(f.number({ label: 'Real power', unit: 'W' })),
    sweep: f.table({
      label: 'Frequency sweep',
      columns: {
        hz: f.number({ label: 'Frequency', unit: 'Hz' }),
        ohms: f.number({ label: 'Impedance', unit: 'Ω' }),
        angle: f.number({ label: 'Phase', unit: '°', decimals: 1 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'sweep',
    x: 'hz',
    y: ['ohms'],
    title: 'Impedance against frequency',
    scale: 'log',
  },
  compute: ({ wiring, resistance: r, inductance, capacitance, frequency, voltage }) => {
    check(
      inductance !== null || capacitance !== null,
      'Enter an inductance, a capacitance, or both.',
      'inductance',
    );
    const l = inductance === null ? null : inductance / 1000;
    const c = capacitance === null ? null : capacitance / 1e6;
    const at = (hz: number) => {
      const w = 2 * Math.PI * hz;
      const xl = l === null ? null : w * l;
      const xc = c === null ? null : 1 / (w * c);
      let re = r;
      let im: number;
      if (wiring === 'series') im = (xl ?? 0) - (xc ?? 0);
      else {
        const g = 1 / r;
        const b = (xc === null ? 0 : 1 / xc) - (xl === null ? 0 : 1 / xl);
        const y2 = g * g + b * b;
        re = g / y2;
        im = -b / y2;
      }
      return { xl, xc, re, im, z: Math.hypot(re, im), angle: degrees(Math.atan2(im, re)) };
    };
    const now = at(frequency);
    const f0 = l !== null && c !== null ? 1 / (2 * Math.PI * Math.sqrt(l * c)) : null;
    // The chart's axis is linear, so a distant resonance is left off.
    const near = f0 !== null && f0 < 5 * frequency && f0 > frequency / 5 ? f0 : null;
    const top = 2 * Math.max(frequency, near ?? 0);
    // The chart spaces points evenly, so use a uniform grid with round steps.
    const raw = top / 40;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
    const sweep = Array.from({ length: Math.ceil(top / step - 1e-9) }, (_, k) => {
      const hz = Number(((k + 1) * step).toPrecision(6));
      const p = at(hz);
      return { hz, ohms: p.z, angle: p.angle };
    });
    const amps = voltage === null ? null : voltage / now.z;
    return {
      impedance: now.z,
      phase: now.angle,
      behavior:
        Math.abs(now.angle) < 0.05
          ? 'Resistive: current in phase with voltage'
          : now.angle > 0
            ? 'Inductive: current lags voltage'
            : 'Capacitive: current leads voltage',
      real: now.re,
      imag: now.im,
      xl: now.xl,
      xc: now.xc,
      factor: now.re / now.z,
      resonance: f0,
      current: amps,
      power: amps === null ? null : amps * amps * now.re,
      sweep,
    };
  },
  examples: [
    {
      title: 'Series RLC below resonance',
      inputs: { resistance: 100, inductance: 10, capacitance: 1, frequency: 1000 },
      outputs: {
        impedance: 138.845733,
        phase: -43.9270401,
        xl: 62.8318531,
        xc: 159.154943,
        resonance: 1591.54943,
      },
    },
    {
      title: 'Parallel RLC above resonance',
      inputs: {
        wiring: 'parallel',
        resistance: 1000,
        inductance: 10,
        capacitance: 1,
        frequency: 2000,
      },
      outputs: { impedance: 212.050044, phase: -77.7574828, real: 44.9652213 },
    },
    {
      title: 'RC load on 60 Hz mains',
      inputs: { resistance: 30, capacitance: 100, frequency: 60, voltage: 120 },
      outputs: {
        impedance: 40.0452161,
        phase: -41.4829252,
        current: 2.99661262,
        power: 269.390616,
        xl: null,
      },
    },
  ],
  refusals: [{ inputs: { resistance: 10, frequency: 50 }, message: 'inductance' }],
});

import { check, defineFormula, f, steps } from 'formulast';
import { asked, need, textbook } from '../_shared/mechanics';

export default defineFormula({
  title: 'Damped oscillation',
  summary:
    'Shows how a mass on a spring with damping settles after being pulled aside and released.',
  about:
    'Friction or a damper drains energy from a vibrating mass. The damping ratio compares the damping with the critical value, the least that stops overshoot. Below 1 the mass swings back and forth with shrinking swings; at 1 or above it eases back without crossing. Give the damping coefficient or the ratio directly. The mass starts at rest, the spring is linear, and the damping force is proportional to speed.',
  tags: [
    'damped oscillation',
    'damping ratio',
    'critical damping',
    'underdamped',
    'overdamped',
    'logarithmic decrement',
    'vibration',
    'mass spring damper',
    'q factor',
  ],
  equation:
    'm·ẍ + c·ẋ + k·x = 0\nωₙ = √(k ÷ m), ζ = c ÷ (2·√(k·m))\nζ < 1: x = x₀·e^(−ζωₙt)·(cos ω_d·t + (ζωₙ ÷ ω_d)·sin ω_d·t)\nω_d = ωₙ·√(1 − ζ²)\nζ = 1: x = x₀·(1 + ωₙt)·e^(−ωₙt)\nδ = 2πζ ÷ √(1 − ζ²), Q = 1 ÷ (2ζ)',
  sources: [textbook(1, '15-5-damped-oscillations', 'Damped Oscillations')],
  inputs: {
    mass: f.number({ label: 'Mass', unit: 'kg', min: 1e-6, max: 1e9 }),
    stiffness: f.number({ label: 'Spring constant', unit: 'N/m', min: 1e-3, max: 1e12 }),
    given: f.choice({
      label: 'Damping given as',
      default: 'coefficient',
      options: { coefficient: 'Damping coefficient', ratio: 'Damping ratio' },
    }),
    coefficient: asked('Damping coefficient', 'N·s/m', 0, 1e12, { given: 'coefficient' }),
    ratio: asked(
      'Damping ratio ζ',
      undefined,
      0,
      1000,
      { given: 'ratio' },
      'Below 1 oscillates, 1 is critical, above 1 is overdamped.',
    ),
    start: f.number({
      label: 'Initial displacement',
      unit: 'cm',
      min: 1e-6,
      max: 1e5,
      default: 10,
    }),
  },
  outputs: {
    zeta: f.number({ label: 'Damping ratio ζ' }),
    regime: f.text({ label: 'Behavior' }),
    natural: f.number({ label: 'Natural frequency', unit: 'Hz' }),
    damped: f.optional(f.number({ label: 'Damped frequency', unit: 'Hz' })),
    period: f.optional(f.number({ label: 'Period of each swing', unit: 's' })),
    c: f.number({ label: 'Damping coefficient', unit: 'N·s/m' }),
    critical: f.number({ label: 'Critical damping coefficient', unit: 'N·s/m' }),
    decrement: f.optional(f.number({ label: 'Logarithmic decrement' })),
    kept: f.optional(f.percent({ label: 'Swing kept after one cycle', decimals: 1 })),
    quality: f.optional(f.number({ label: 'Quality factor Q' })),
    settle: f.optional(f.number({ label: 'Time to settle within 2%', unit: 's' })),
    motion: f.table({
      label: 'Position over time',
      columns: {
        t: f.number({ label: 'Time', unit: 's' }),
        x: f.number({ label: 'Position', unit: 'cm' }),
      },
    }),
  },
  chart: { type: 'line', table: 'motion', x: 't', y: ['x'], title: 'Motion after release' },
  compute: (i) => {
    const w = Math.sqrt(i.stiffness / i.mass);
    const critical = 2 * Math.sqrt(i.stiffness * i.mass);
    const z =
      i.given === 'ratio'
        ? need(i.ratio, 'ratio', 'the damping ratio')
        : need(i.coefficient, 'coefficient', 'the damping coefficient') / critical;
    check(
      z <= 1000,
      'That damping is more than 1,000 times critical. Lower the coefficient.',
      'coefficient',
    );
    const crit = Math.abs(z - 1) < 1e-9;
    const under = !crit && z < 1;
    const a = z * w;
    const wd = under ? w * Math.sqrt(1 - z * z) : 0;
    const root = Math.sqrt(Math.max(0, z * z - 1));
    const slow = w / (z + root); // magnitude of the slow root when overdamped
    const fast = w * (z + root);
    const x = (t: number) => {
      if (crit) return (1 + w * t) * Math.exp(-w * t);
      if (under) return Math.exp(-a * t) * (Math.cos(wd * t) + (a / wd) * Math.sin(wd * t));
      return (fast * Math.exp(-slow * t) - slow * Math.exp(-fast * t)) / (fast - slow);
    };
    let settle: number | null = null;
    if (under && z > 0) {
      // The last moment |x| exceeds 2% lies in one of the final half cycles before the envelope does.
      const amp = 1 / Math.sqrt(1 - z * z);
      const phase = Math.atan2(a, wd);
      const limit = Math.log(amp / 0.02) / a;
      let n = Math.floor((limit * wd) / Math.PI);
      for (let tries = 0; tries < 3 && n >= 0; tries++, n--) {
        const tp = (n * Math.PI) / wd;
        if (Math.abs(x(tp)) < 0.02) continue;
        let lo = tp;
        let hi = tp + (Math.PI / 2 + phase) / wd;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (Math.abs(x(mid)) > 0.02) lo = mid;
          else hi = mid;
        }
        settle = hi;
        break;
      }
    } else if (!under) {
      let lo = 0;
      let hi = 10 / slow;
      for (let k = 0; k < 80; k++) {
        const mid = (lo + hi) / 2;
        if (x(mid) > 0.02) lo = mid;
        else hi = mid;
      }
      settle = hi;
    }
    const T = under ? (2 * Math.PI) / wd : 0;
    const end =
      settle === null ? 5 * T : under ? Math.min(Math.max(settle * 1.15, T), 12 * T) : settle * 1.3;
    const dec = under ? (2 * Math.PI * z) / Math.sqrt(1 - z * z) : null;
    return {
      zeta: z,
      regime:
        z === 0 ? 'Undamped' : crit ? 'Critically damped' : under ? 'Underdamped' : 'Overdamped',
      natural: w / (2 * Math.PI),
      damped: under ? wd / (2 * Math.PI) : null,
      period: under ? T : null,
      c: z * critical,
      critical,
      decrement: dec,
      kept: dec === null ? null : 100 * Math.exp(-dec),
      quality: z > 0 ? 1 / (2 * z) : null,
      settle,
      motion: steps(0, end, 181).map((t) => ({ t, x: i.start * x(t) })),
    };
  },
  examples: [
    {
      title: 'Lightly damped spring',
      inputs: { mass: 2, stiffness: 200, coefficient: 4 },
      outputs: {
        zeta: 0.1,
        regime: 'Underdamped',
        damped: 1.58357169,
        quality: 5,
        settle: 3.83832,
      },
      tolerance: 0.001,
    },
    {
      title: 'Car suspension corner',
      inputs: { mass: 400, stiffness: 20000, given: 'ratio', ratio: 0.3 },
      outputs: { c: 1697.05627, settle: 1.58816183 },
      tolerance: 0.001,
    },
    {
      title: 'Critical damping',
      inputs: { mass: 1, stiffness: 100, coefficient: 20 },
      outputs: { regime: 'Critically damped', settle: 0.583392 },
      tolerance: 0.001,
    },
    {
      title: 'Overdamped door closer',
      inputs: { mass: 1, stiffness: 100, given: 'ratio', ratio: 3 },
      outputs: { regime: 'Overdamped', damped: null, settle: 2.29749603 },
      tolerance: 0.001,
    },
    {
      title: 'No damping',
      inputs: { mass: 1, stiffness: 100, coefficient: 0 },
      outputs: { regime: 'Undamped', period: 0.628318531, settle: null },
    },
  ],
});

import { check, defineFormula, f } from 'formulast';
import { maybe, num, opt, out } from '../_shared/fields';

type Gains = { kc: number; ti: number; td: number };

const time = { timeUnit: { min: { unit: 'min' } } };

function tune(rule: string, pid: boolean, K: number, tau: number, th: number, tc: number): Gains {
  const r = th / tau;
  const base = tau / (K * th);
  if (rule === 'zn')
    return pid
      ? { kc: 1.2 * base, ti: 2 * th, td: 0.5 * th }
      : { kc: 0.9 * base, ti: th / 0.3, td: 0 };
  if (rule === 'cc')
    return pid
      ? {
          kc: base * (4 / 3 + r / 4),
          ti: (th * (32 + 6 * r)) / (13 + 8 * r),
          td: (4 * th) / (11 + 2 * r),
        }
      : { kc: base * (0.9 + r / 12), ti: (th * (30 + 3 * r)) / (9 + 20 * r), td: 0 };
  if (!pid) return { kc: tau / (K * (tc + th)), ti: tau, td: 0 };
  const ti = tau + th / 2;
  return { kc: ti / (K * (tc + th / 2)), ti, td: (tau * th) / (2 * tau + th) };
}

/** Weights that carry a first-order lag across one step under a linear input. */
function ramp(T: number, dt: number) {
  const h = dt / T;
  const moved = -Math.expm1(-h);
  const late = h < 1e-4 ? h / 2 : 1 - moved / h;
  return [1 - moved, moved - late, late];
}

/** Nyquist test: the loop gain must not encircle −1. */
function stable(loop: number, tau: number, th: number, g: Gains) {
  const at = (w: number) => {
    let re = 1;
    let im = -1 / (w * g.ti);
    if (g.td > 0) {
      const x = (w * g.td) / 10;
      const k = 10 / (1 + x * x);
      re += k * x * x;
      im += k * x;
    }
    return [
      (loop * Math.hypot(re, im)) / Math.hypot(1, w * tau),
      Math.atan2(im, re) - Math.atan(w * tau) - w * th,
    ];
  };
  const band = (phase: number) => Math.floor((phase + Math.PI) / (2 * Math.PI));
  // Past this frequency the loop gain stays below one.
  const top = Math.max((12 * loop) / tau, 10 / th);
  let w = 1e-3 / Math.max(tau, th, g.ti);
  let [m0, p0] = at(w);
  let net = 0;
  for (let i = 0; i < 6000 && w < top; i++) {
    w = Math.min(w * 1.05, w + 0.3 / th);
    const [m, p] = at(w);
    const [b0, b1] = [band(p0), band(p)];
    if (b0 !== b1) {
      const edge = Math.max(b0, b1) * 2 * Math.PI - Math.PI;
      if (m0 + ((edge - p0) / (p - p0)) * (m - m0) >= 1) net += b0 - b1;
    }
    [m0, p0] = [m, p];
  }
  return net === 0;
}

/** Closed-loop response to a unit setpoint step, derivative on measurement. */
function simulate(K: number, tau: number, th: number, g: Gains, horizon: number) {
  const loop = K * g.kc;
  if (!stable(loop, tau, th, g)) return null;
  // Resolve the dead time and the pace the loop itself sets.
  const pace = Math.min(th, (2 * tau) / loop);
  const want = Math.max(60, Math.ceil((40 * th) / pace));
  const lag = Math.max(20, Math.min(want, Math.floor((30000 * th) / horizon)));
  const dt = th / lag;
  const n = Math.ceil(horizon / dt);
  const buf = new Float64Array(lag);
  const [d, a0, a1] = ramp(tau, dt);
  const gainD = g.td > 0 ? 10 : 0;
  const [fd, f0, f1] = g.td > 0 ? ramp(g.td / 10, dt) : [1, 0, 0];
  const ki = dt / 2 / g.ti;
  const samples = [0];
  let y = 0;
  let integral = 0;
  let filt = 0;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const slot = i % lag;
    const u0 = buf[slot];
    buf[slot] = loop * (1 - y + integral - gainD * (y - filt));
    // The first command arrives as a jump, so nothing ramps up to it.
    const u1 = i + 1 <= lag ? 0 : buf[(slot + 1) % lag];
    const next = d * y + a0 * u0 + a1 * u1;
    if (g.td > 0) filt = fd * filt + f0 * y + f1 * next;
    integral += ki * (2 - y - next);
    y = next;
    if (!(Math.abs(y) < 1e3)) return null;
    if (y > peak) peak = y;
    while (samples.length <= 80 && (samples.length * n) / 80 <= i + 1) samples.push(y);
  }
  return { peak, samples };
}

const NAMES = { imc: 'IMC', zn: 'Ziegler–Nichols', cc: 'Cohen–Coon' } as const;

export default defineFormula({
  title: 'PID tuning',
  summary: 'Suggests starting PI or PID settings from a first-order plus dead time process model.',
  about:
    'Model the process by its gain, time constant, and dead time, found from an open-loop step test. Settings are for the ideal (ISA standard) form, where integral and derivative terms share the controller gain; convert them if your controller uses the series or parallel form. IMC gives a smooth, adjustable response through the closed-loop time constant λ. Ziegler–Nichols and Cohen–Coon aim for fast disturbance rejection and often overshoot on setpoint changes. The chart simulates a setpoint step of one unit with derivative on measurement and no output limits. Treat every result as a starting point.',
  tags: [
    'pid tuning',
    'ziegler nichols',
    'cohen coon',
    'imc tuning',
    'lambda tuning',
    'fopdt',
    'process control',
    'controller gain',
    'how to tune a pid loop',
  ],
  equation:
    'IMC PI: Kc = τ ÷ (K(λ + θ)), τI = τ\nIMC PID: Kc = (τ + θ/2) ÷ (K(λ + θ/2)), τI = τ + θ/2, τD = τθ ÷ (2τ + θ)\nZN PI: Kc = 0.9τ ÷ Kθ, τI = 3.33θ\nZN PID: Kc = 1.2τ ÷ Kθ, τI = 2θ, τD = 0.5θ\nCC PI: Kc = (τ/Kθ)(0.9 + r/12), τI = θ(30 + 3r) ÷ (9 + 20r)\nCC PID: Kc = (τ/Kθ)(4/3 + r/4), τI = θ(32 + 6r) ÷ (13 + 8r), τD = 4θ ÷ (11 + 2r)\nr = θ ÷ τ',
  sources: [
    {
      title: 'APMonitor, Proportional integral derivative control',
      url: 'https://apmonitor.com/pdc/index.php/Main/ProportionalIntegralDerivative',
    },
    {
      title:
        'Ziegler and Nichols, Optimum settings for automatic controllers, Trans. ASME 64 (1942)',
    },
    {
      title: 'Cohen and Coon, Theoretical consideration of retarded control, Trans. ASME 75 (1953)',
    },
    {
      title: 'Rivera, Morari, and Skogestad, Internal model control: PID controller design (1986)',
    },
  ],
  inputs: {
    gain: num('Process gain K', '', -1e6, 1e6, {
      help: 'Change in process value ÷ change in controller output.',
    }),
    timeUnit: f.choice({
      label: 'Time unit',
      options: { s: 'Seconds', min: 'Minutes' },
      default: 's',
    }),
    tau: num('Time constant τ', 's', 0.001, 1e6, { follows: time }),
    dead: num('Dead time θ', 's', 0.0001, 1e6, { follows: time }),
    rule: f.choice({
      label: 'Tuning rule',
      options: { imc: 'IMC (lambda)', zn: 'Ziegler–Nichols open loop', cc: 'Cohen–Coon' },
      default: 'imc',
    }),
    type: f.choice({ label: 'Controller', options: { pi: 'PI', pid: 'PID' }, default: 'pi' }),
    lambda: opt('Closed-loop time constant λ', 's', 0.0001, 1e7, {
      follows: time,
      when: { rule: 'imc' },
      help: 'Blank uses the larger of τ and θ. Larger is gentler.',
    }),
  },
  outputs: {
    kc: out('Controller gain Kc'),
    ti: out('Integral time τI', 's', { follows: time }),
    td: maybe('Derivative time τD', 's', { follows: time }),
    ki: out('Parallel integral gain Ki = Kc/τI', '1/s', {
      follows: { timeUnit: { min: { unit: '1/min' } } },
    }),
    kd: maybe('Parallel derivative gain Kd = Kc·τD', 's', { follows: time }),
    used: maybe('λ used', 's', { follows: time }),
    overshoot: f.optional(f.percent({ label: 'Simulated overshoot', decimals: 1 })),
    warning: f.optional(f.text({ label: 'Note' })),
    compare: f.table({
      label: 'All rules',
      columns: {
        name: f.text({ label: 'Rule' }),
        kc: out('Kc'),
        ti: out('τI', 's', { follows: time }),
        td: out('τD', 's', { follows: time }),
      },
    }),
    response: f.table({
      label: 'Simulated response',
      columns: {
        t: out('Time', 's', { follows: time }),
        y: out('Process value', '', { decimals: 3 }),
        sp: out('Setpoint'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'response',
    x: 't',
    y: ['y', 'sp'],
    title: 'Response to a setpoint step',
  },
  compute: ({ gain, tau, dead, rule, type, lambda }) => {
    check(Math.abs(gain) >= 1e-6, 'The process gain must be nonzero.', 'gain');
    const r = dead / tau;
    check(
      r >= 0.01 && r <= 10,
      'Keep dead time between 1% and 1,000% of the time constant.',
      'dead',
    );
    const pid = type === 'pid';
    const tc = lambda ?? Math.max(tau, dead);
    check(
      tc >= 0.1 * dead && tc <= 50 * (tau + dead),
      'Choose λ between a tenth of the dead time and 50 times τ + θ.',
      'lambda',
    );
    const g = tune(rule, pid, gain, tau, dead, tc);
    const pace = rule === 'imc' ? tc + dead : tau + dead;
    const span = Math.min(400 * dead, Math.max(20 * dead, 8 * pace, 3 * g.ti));
    const ys = simulate(gain, tau, dead, g, span);
    const notes: string[] = [];
    if (!ys) notes.push('The simulated loop is unstable with these settings.');
    if (rule !== 'imc' && (r < 0.1 || r > 1))
      notes.push(
        'This rule is generally applied when dead time is between 0.1 and 1 time constant.',
      );
    return {
      kc: g.kc,
      ti: g.ti,
      td: pid ? g.td : null,
      ki: g.kc / g.ti,
      kd: pid ? g.kc * g.td : null,
      used: rule === 'imc' ? tc : null,
      overshoot: ys ? Math.max(0, (ys.peak - 1) * 100) : null,
      warning: notes.length ? notes.join(' ') : null,
      compare: (['imc', 'zn', 'cc'] as const).map((k) => ({
        name: NAMES[k],
        ...tune(k, pid, gain, tau, dead, tc),
      })),
      response: ys
        ? Array.from({ length: 81 }, (_, i) => ({ t: (span * i) / 80, y: ys.samples[i], sp: 1 }))
        : [],
    };
  },
  examples: [
    {
      title: 'IMC PI for a temperature loop',
      inputs: { gain: 2, tau: 10, dead: 2 },
      outputs: { kc: 10 / 24, ti: 10, used: 10 },
    },
    {
      title: 'IMC PID',
      inputs: { gain: 2, tau: 10, dead: 2, type: 'pid', lambda: 5 },
      outputs: { kc: 11 / 12, ti: 11, td: 20 / 22 },
    },
    {
      title: 'Ziegler–Nichols PID',
      inputs: { gain: 1.5, timeUnit: 'min', tau: 6, dead: 1.5, rule: 'zn', type: 'pid' },
      outputs: { kc: 3.2, ti: 3, td: 0.75, kd: 2.4 },
    },
    {
      title: 'Cohen–Coon PID',
      inputs: { gain: 1, tau: 10, dead: 5, rule: 'cc', type: 'pid' },
      outputs: { kc: 2.91666667, ti: 10.2941176, td: 1.66666667 },
    },
    {
      title: 'Cohen–Coon PI, reverse acting',
      inputs: { gain: -0.5, tau: 20, dead: 4, rule: 'cc' },
      outputs: { kc: -9.16666667, ti: 9.41538462 },
    },
    {
      title: 'Ziegler–Nichols PID, short dead time',
      inputs: { gain: 1, tau: 10, dead: 1, rule: 'zn', type: 'pid' },
      outputs: { kc: 12, overshoot: 77.41 },
      tolerance: 0.3,
    },
    {
      title: 'Cohen–Coon PID, short dead time',
      inputs: { gain: 1, tau: 10, dead: 1, rule: 'cc', type: 'pid' },
      outputs: { overshoot: 93.75 },
      tolerance: 0.3,
    },
    {
      title: 'Aggressive IMC PID',
      inputs: { gain: 1, tau: 10, dead: 2, type: 'pid', lambda: 0.6 },
      outputs: { overshoot: 47.09 },
      tolerance: 0.3,
    },
  ],
  refusals: [{ inputs: { gain: 0, tau: 10, dead: 1 }, message: 'nonzero' }],
});

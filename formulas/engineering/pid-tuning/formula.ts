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

/** Closed-loop response to a unit setpoint step, derivative on measurement. */
function simulate(K: number, tau: number, th: number, g: Gains, horizon: number, n: number) {
  const dt = horizon / n;
  const lag = Math.max(1, Math.round(th / dt));
  const buf = new Float64Array(lag);
  const decay = Math.exp(-dt / tau);
  const ys = new Float64Array(n + 1);
  let y = 0;
  let integral = 0;
  let prev = 0;
  let filt = 0;
  const alpha = g.td > 0 ? dt / (g.td / 10 + dt) : 0;
  for (let i = 0; i < n; i++) {
    const e = 1 - y;
    if (g.td > 0) filt += alpha * ((-(y - prev) / dt) * g.td - filt);
    prev = y;
    const u = g.kc * (e + integral / g.ti + filt);
    integral += e * dt;
    const slot = i % lag;
    const delayed = buf[slot];
    buf[slot] = u;
    y = decay * y + (1 - decay) * K * delayed;
    if (!(Math.abs(y) < 50)) return null;
    ys[i + 1] = y;
  }
  // A swing that is still growing late in the run marks an unstable loop.
  let early = 0;
  let late = 0;
  for (let i = Math.floor(n / 2); i < n; i++) {
    const d = Math.abs(ys[i] - 1);
    if (i < (3 * n) / 4) early = Math.max(early, d);
    else late = Math.max(late, d);
  }
  return late > 0.5 && late > early * 1.05 ? null : ys;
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
    const each = Math.min(100, Math.max(15, Math.ceil((10 * span) / dead / 80)));
    const ys = simulate(gain, tau, dead, g, span, 80 * each);
    let peak = 0;
    if (ys) for (const y of ys) peak = Math.max(peak, y);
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
      overshoot: ys ? Math.max(0, (peak - 1) * 100) : null,
      warning: notes.length ? notes.join(' ') : null,
      compare: (['imc', 'zn', 'cc'] as const).map((k) => ({
        name: NAMES[k],
        ...tune(k, pid, gain, tau, dead, tc),
      })),
      response: ys
        ? Array.from({ length: 81 }, (_, i) => ({ t: (span * i) / 80, y: ys[i * each], sp: 1 }))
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
  ],
  refusals: [{ inputs: { gain: 0, tau: 10, dead: 1 }, message: 'nonzero' }],
});

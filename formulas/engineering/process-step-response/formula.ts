import { check, defineFormula, f } from 'formulast';
import { num, opt, out } from '../_shared/fields';

const shape = (t: number, tau: number, th: number) => (t <= th ? 0 : -Math.expm1(-(t - th) / tau));

export default defineFormula({
  title: 'Process step response',
  summary: 'Fits gain, time constant, and dead time to data from an open-loop step test.',
  about:
    'With the controller in manual, step its output once and record the process value until it settles. This fits a first-order plus dead time model by least squares, the model most PID tuning rules start from. Times share one unit of your choice, and the fitted parameters keep it. Without a stated baseline, the readings at or before the step are averaged. The two-point estimate from the 28.3% and 63.2% crossings is shown for comparison. Record for at least three or four time constants; a test cut short leaves the gain uncertain. Integrating processes such as tank level need a different model.',
  tags: [
    'step response',
    'fopdt',
    'step test',
    'bump test',
    'process identification',
    'time constant',
    'dead time',
    'process control',
    'pid tuning',
    'how to find process gain',
  ],
  equation:
    'y(t) = y₀ + K Δu (1 − e^(−(t − θ)/τ)) for t > θ\nleast squares over K, τ, θ\ntwo-point (Smith): τ = 1.5 (t₆₃.₂ − t₂₈.₃), θ = t₆₃.₂ − τ',
  sources: [
    {
      title: 'APMonitor, First order plus dead time',
      url: 'https://apmonitor.com/pdc/index.php/Main/FirstOrderGraphical',
    },
    { title: 'C. L. Smith, Digital Computer Process Control (1972)' },
  ],
  inputs: {
    data: f.table({
      label: 'Recorded response',
      min: 6,
      max: 200,
      columns: {
        t: num('Time', '', -1e6, 1e7),
        y: num('Process value', '', -1e9, 1e9),
      },
    }),
    step: num('Size of input step', '', -1e9, 1e9, {
      help: 'New controller output minus old, such as +10 for 40% to 50%.',
    }),
    at: num('Time of step', '', -1e6, 1e7, { default: 0 }),
    baseline: opt('Baseline before step', '', -1e9, 1e9, { advanced: true }),
  },
  outputs: {
    gain: out('Process gain K'),
    tau: out('Time constant τ'),
    dead: out('Dead time θ'),
    r2: out('Fit R²', '', { decimals: 4 }),
    rmse: out('RMS error'),
    settle: out('Time to 98% (θ + 4τ)'),
    final: out('Fitted final value'),
    tau2: f.optional(out('Two-point τ')),
    dead2: f.optional(out('Two-point θ')),
    warning: f.optional(f.text({ label: 'Note' })),
    fit: f.table({
      label: 'Data and fit',
      columns: {
        t: out('Time'),
        y: out('Measured'),
        model: out('Model'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'fit',
    x: 't',
    y: ['y', 'model'],
    title: 'Measured and fitted response',
    scale: 'fit',
  },
  compute: ({ data, step, at, baseline }) => {
    check(step !== 0, 'The input step can’t be zero.', 'step');
    for (let i = 1; i < data.length; i++)
      check(data[i].t > data[i - 1].t, `Row ${i + 1}: times must increase.`, 'data');
    const before = data.filter((d) => d.t <= at);
    check(
      baseline !== null || before.length > 0,
      'Include a reading at or before the step, or give a baseline.',
      'at',
    );
    const y0 = baseline ?? before.reduce((s, d) => s + d.y, 0) / before.length;
    const after = data.filter((d) => d.t > at);
    check(after.length >= 5, 'Include at least five readings after the step.', 'data');
    const n = after.length;
    const ts = after.map((d) => d.t - at);
    const dy = after.map((d) => d.y - y0);
    const T = ts[n - 1];
    let ss = 0;
    for (const v of dy) ss += v * v;
    check(ss > 0, 'The process value never moves from its baseline.', 'data');

    const evalAt = (tau: number, th: number) => {
      let sxy = 0;
      let sxx = 0;
      for (let i = 0; i < n; i++) {
        const m = shape(ts[i], tau, th);
        sxy += m * dy[i];
        sxx += m * m;
      }
      return sxx > 0 ? { err: ss - (sxy * sxy) / sxx, amp: sxy / sxx } : { err: ss, amp: 0 };
    };
    const lo = T / 500;
    const hi = T * 5;
    let best = { tau: T / 4, th: 0, err: Infinity };
    const tryIt = (tau: number, th: number) => {
      if (tau < lo || tau > hi || th < 0 || th > ts[n - 3]) return;
      const { err } = evalAt(tau, th);
      if (err < best.err) best = { tau, th, err };
    };
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 12; j++) tryIt(lo * (hi / lo) ** (i / 15), (0.7 * T * j) / 12);
    let a = 0.35;
    let b = T / 15;
    for (let it = 0; it < 120 && (a > 1e-6 || b > T * 1e-7); it++) {
      const { tau, th, err } = best;
      const up = 1 + a;
      tryIt(tau * up, th);
      tryIt(tau / up, th);
      tryIt(tau, th + b);
      tryIt(tau, th - b);
      tryIt(tau * up, th - b);
      tryIt(tau / up, th + b);
      if (best.err >= err) {
        a /= 2;
        b /= 2;
      }
    }
    const { tau, th } = best;
    const { amp } = evalAt(tau, th);
    let sse = 0;
    for (let i = 0; i < n; i++) sse += (dy[i] - amp * shape(ts[i], tau, th)) ** 2;
    const mean = dy.reduce((s, v) => s + v, 0) / n;
    const sst = dy.reduce((s, v) => s + (v - mean) ** 2, 0);
    check(
      sst > 0 && Math.abs(amp) > 0,
      'The readings after the step are flat, so no time constant can be fitted.',
      'data',
    );

    const tail = dy.slice(-Math.max(1, Math.round(n / 10)));
    const end = tail.reduce((s, v) => s + v, 0) / tail.length;
    const cross = (p: number) => {
      let [t0, v0] = [0, 0];
      for (let i = 0; i < n; i++) {
        const v = dy[i] / end;
        if (v >= p) return t0 + ((ts[i] - t0) * (p - v0)) / (v - v0);
        [t0, v0] = [ts[i], v];
      }
      return null;
    };
    const c1 = end ? cross(0.283) : null;
    const c2 = end ? cross(0.632) : null;
    const tau2 = c1 !== null && c2 !== null && c2 > c1 ? 1.5 * (c2 - c1) : null;
    return {
      gain: amp / step,
      tau,
      dead: th,
      r2: 1 - sse / sst,
      rmse: Math.sqrt(sse / n),
      settle: th + 4 * tau,
      final: y0 + amp,
      tau2,
      dead2: tau2 === null ? null : Math.max(0, c2! - tau2),
      warning:
        T - th < 3 * tau
          ? 'The record covers under three time constants, so the gain is extrapolated.'
          : null,
      fit: data.map((d) => ({ t: d.t, y: d.y, model: y0 + amp * shape(d.t - at, tau, th) })),
    };
  },
  examples: [
    {
      title: 'Heater step test',
      inputs: {
        step: 10,
        data: [
          { t: 0.0, y: 40.0 },
          { t: 2.5, y: 40.0 },
          { t: 5.0, y: 43.318 },
          { t: 7.5, y: 46.4533 },
          { t: 10.0, y: 48.7471 },
          { t: 12.5, y: 50.4253 },
          { t: 15.0, y: 51.653 },
          { t: 17.5, y: 52.5513 },
          { t: 20.0, y: 53.2085 },
          { t: 22.5, y: 53.6893 },
          { t: 25.0, y: 54.0411 },
          { t: 27.5, y: 54.2984 },
          { t: 30.0, y: 54.4867 },
          { t: 32.5, y: 54.6245 },
          { t: 35.0, y: 54.7253 },
          { t: 37.5, y: 54.799 },
          { t: 40.0, y: 54.8529 },
        ],
      },
      outputs: { gain: 1.5, tau: 8, dead: 3 },
      tolerance: 0.02,
    },
    {
      title: 'Downward step at t = 5',
      inputs: {
        step: -5,
        at: 5,
        data: [
          { t: 3.0, y: 50.0 },
          { t: 4.0, y: 50.0 },
          { t: 5.0, y: 50.0 },
          { t: 6.0, y: 50.0 },
          { t: 7.0, y: 49.53 },
          { t: 8.0, y: 48.7492 },
          { t: 9.0, y: 48.141 },
          { t: 10.0, y: 47.6674 },
          { t: 11.0, y: 47.2986 },
          { t: 12.0, y: 47.0114 },
          { t: 13.0, y: 46.7876 },
          { t: 14.0, y: 46.6134 },
          { t: 15.0, y: 46.4777 },
          { t: 16.0, y: 46.3721 },
          { t: 17.0, y: 46.2898 },
          { t: 18.0, y: 46.2257 },
          { t: 19.0, y: 46.1757 },
          { t: 20.0, y: 46.1369 },
          { t: 21.0, y: 46.1066 },
          { t: 22.0, y: 46.083 },
          { t: 23.0, y: 46.0647 },
          { t: 24.0, y: 46.0504 },
          { t: 25.0, y: 46.0392 },
        ],
      },
      outputs: { gain: 0.8, tau: 4, dead: 1.5, final: 46 },
      tolerance: 0.02,
    },
    {
      title: 'Noisy flow loop',
      inputs: {
        step: 20,
        data: [
          { t: 0.0, y: 60.0 },
          { t: 1.5, y: 60.09 },
          { t: 3.0, y: 61.76 },
          { t: 4.5, y: 63.82 },
          { t: 6.0, y: 65.7 },
          { t: 7.5, y: 66.9 },
          { t: 9.0, y: 68.28 },
          { t: 10.5, y: 69.49 },
          { t: 12.0, y: 69.59 },
          { t: 13.5, y: 70.05 },
          { t: 15.0, y: 70.77 },
          { t: 16.5, y: 71.04 },
          { t: 18.0, y: 71.2 },
          { t: 19.5, y: 71.07 },
          { t: 21.0, y: 71.49 },
          { t: 22.5, y: 71.81 },
          { t: 24.0, y: 71.29 },
          { t: 25.5, y: 71.62 },
          { t: 27.0, y: 71.24 },
          { t: 28.5, y: 71.47 },
          { t: 30.0, y: 71.33 },
        ],
      },
      outputs: { gain: 0.584518889, tau: 5.48883421, dead: 2.22266957 },
      tolerance: 0.05,
    },
  ],
});

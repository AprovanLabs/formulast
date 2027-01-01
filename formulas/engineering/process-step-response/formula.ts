import { check, clamp, defineFormula, f } from 'formulast';
import { num, opt, out } from '../_shared/fields';

const shape = (t: number, tau: number, th: number) => (t <= th ? 0 : -Math.expm1(-(t - th) / tau));

type Fit = { tau: number; th: number; err: number; amp: number };

/** Least-squares fit of τ and θ from several starts; the amplitude follows in closed form. */
function fitModel(ts: number[], dy: number[], ss: number, guess: [number, number] | null): Fit {
  const n = ts.length;
  const T = ts[n - 1];
  const lo = T / 500;
  const hi = T * 5;
  const last = ts[n - 3];
  let work = 0;
  const at = (tau: number, th: number): Fit => {
    work += n;
    const a = clamp(tau, lo, hi);
    const b = clamp(th, 0, last);
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < n; i++) {
      if (ts[i] <= b) continue;
      const m = -Math.expm1((b - ts[i]) / a);
      sxy += m * dy[i];
      sxx += m * m;
    }
    return sxx > 0
      ? { tau: a, th: b, err: Math.max(0, ss - (sxy * sxy) / sxx), amp: sxy / sxx }
      : { tau: a, th: b, err: ss, amp: 0 };
  };

  // Levenberg–Marquardt over log τ and θ, with the amplitude projected out.
  const refine = (start: Fit, limit: number, cap: number) => {
    let c = start;
    let mu = 0.01;
    for (let it = 0; it < limit && work < cap && c.amp && c.err > ss * 1e-14; it++) {
      work += 2 * n;
      let aa = 0;
      let ab = 0;
      let bb = 0;
      let am = 0;
      let bm = 0;
      let mm = 0;
      let ga = 0;
      let gb = 0;
      for (let i = 0; i < n; i++) {
        const x = (ts[i] - c.th) / c.tau;
        if (x <= 0) continue;
        const m = -Math.expm1(-x);
        const e = 1 - m;
        const ja = -x * e;
        const jb = -e / c.tau;
        const r = dy[i] / c.amp - m;
        aa += ja * ja;
        ab += ja * jb;
        bb += jb * jb;
        am += ja * m;
        bm += jb * m;
        mm += m * m;
        ga += ja * r;
        gb += jb * r;
      }
      aa -= (am * am) / mm;
      ab -= (am * bm) / mm;
      bb -= (bm * bm) / mm;
      if (!(aa > 0 && bb > 0)) break;
      let moved = false;
      for (let k = 0; k < 6; k++) {
        const p = aa * (1 + mu);
        const q = bb * (1 + mu);
        const det = p * q - ab * ab;
        let da = (q * ga - ab * gb) / det;
        let db = (p * gb - ab * ga) / det;
        const scale = Math.max(1, Math.abs(da) / 0.7, Math.abs(db) / c.tau);
        da /= scale;
        db /= scale;
        const next = at(c.tau * Math.exp(da), c.th + db);
        if (next.err < c.err) {
          moved = c.err - next.err > 1e-10 * c.err + 1e-14 * ss;
          c = next;
          mu = Math.max(mu / 3, 1e-9);
          break;
        }
        mu *= 5;
      }
      if (!moved) break;
    }
    return c;
  };

  const grid: Fit[] = [];
  for (let j = 0; j < 12; j++) {
    let top: Fit | null = null;
    for (let i = 0; i < 12; i++) {
      const c = at(lo * (hi / lo) ** (i / 11), (last * j) / 12);
      if (!top || c.err < top.err) top = c;
    }
    grid.push(top!);
  }
  grid.sort((a, b) => a.err - b.err);
  const starts: Fit[] = [];
  if (guess) {
    const [tau, th] = guess;
    starts.push(at(tau, th), at(tau * 2, th - tau / 2));
  }
  const picked: Fit[] = [];
  for (const c of grid) {
    if (picked.length === 3) break;
    if (picked.every((p) => Math.abs(p.th - c.th) > last / 8)) picked.push(c);
  }
  let best = grid[0];
  const cap = work + 30000;
  for (const s of [...starts, ...picked]) {
    const c = refine(s, 25, cap);
    if (c.err <= best.err) best = c;
  }
  return refine(best, 40, cap + 10000);
}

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
    const { tau, th, amp } = fitModel(ts, dy, ss, tau2 === null ? null : [tau2, c2! - tau2]);
    let sse = 0;
    for (let i = 0; i < n; i++) sse += (dy[i] - amp * shape(ts[i], tau, th)) ** 2;
    const mean = dy.reduce((s, v) => s + v, 0) / n;
    const sst = dy.reduce((s, v) => s + (v - mean) ** 2, 0);
    check(
      sst > 0 && Math.abs(amp) > 0,
      'The readings after the step are flat, so no time constant can be fitted.',
      'data',
    );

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
          : ts.filter((t) => t > th && t < th + 2 * tau).length < 3
            ? 'Fewer than three readings fall on the rise, so τ and θ are rough.'
            : null,
      fit: data.map((d) => ({ t: d.t, y: d.y, model: y0 + amp * shape(d.t - at, tau, th) })),
    };
  },
  examples: [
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
      title: 'Fast response after a long delay',
      inputs: {
        step: 1,
        data: [
          { t: 0, y: 50 },
          { t: 1, y: 50 },
          { t: 2, y: 50 },
          { t: 3, y: 50 },
          { t: 4, y: 50 },
          { t: 5, y: 50 },
          { t: 6, y: 50 },
          { t: 7, y: 50 },
          { t: 8, y: 50 },
          { t: 9, y: 50 },
          { t: 10, y: 50 },
          { t: 11, y: 50 },
          { t: 12, y: 50 },
          { t: 13, y: 50 },
          { t: 14, y: 50 },
          { t: 15, y: 50 },
          { t: 16, y: 50 },
          { t: 17, y: 50 },
          { t: 18, y: 50 },
          { t: 19, y: 50 },
          { t: 20, y: 50 },
          { t: 21, y: 50 },
          { t: 22, y: 50 },
          { t: 23, y: 50 },
          { t: 24, y: 50 },
          { t: 25, y: 50 },
          { t: 26, y: 50 },
          { t: 27, y: 50 },
          { t: 28, y: 50 },
          { t: 29, y: 50 },
          { t: 30, y: 50 },
          { t: 31, y: 50 },
          { t: 32, y: 50 },
          { t: 33, y: 50 },
          { t: 34, y: 50 },
          { t: 35, y: 50 },
          { t: 36, y: 50 },
          { t: 37, y: 50 },
          { t: 38, y: 50 },
          { t: 39, y: 50 },
          { t: 40, y: 53.935 },
          { t: 41, y: 56.321 },
          { t: 42, y: 57.769 },
          { t: 43, y: 58.647 },
          { t: 44, y: 59.179 },
          { t: 45, y: 59.502 },
          { t: 46, y: 59.698 },
          { t: 47, y: 59.817 },
          { t: 48, y: 59.889 },
          { t: 49, y: 59.933 },
          { t: 50, y: 59.959 },
          { t: 51, y: 59.975 },
          { t: 52, y: 59.985 },
          { t: 53, y: 59.991 },
          { t: 54, y: 59.994 },
          { t: 55, y: 59.997 },
          { t: 56, y: 59.998 },
          { t: 57, y: 59.999 },
          { t: 58, y: 59.999 },
          { t: 59, y: 60.0 },
          { t: 60, y: 60.0 },
          { t: 61, y: 60.0 },
          { t: 62, y: 60.0 },
          { t: 63, y: 60.0 },
          { t: 64, y: 60.0 },
          { t: 65, y: 60.0 },
          { t: 66, y: 60.0 },
          { t: 67, y: 60.0 },
          { t: 68, y: 60.0 },
          { t: 69, y: 60.0 },
          { t: 70, y: 60.0 },
          { t: 71, y: 60.0 },
          { t: 72, y: 60.0 },
          { t: 73, y: 60.0 },
          { t: 74, y: 60.0 },
          { t: 75, y: 60.0 },
          { t: 76, y: 60.0 },
          { t: 77, y: 60.0 },
          { t: 78, y: 60.0 },
          { t: 79, y: 60.0 },
          { t: 80, y: 60.0 },
          { t: 81, y: 60.0 },
          { t: 82, y: 60.0 },
          { t: 83, y: 60.0 },
          { t: 84, y: 60.0 },
          { t: 85, y: 60.0 },
          { t: 86, y: 60.0 },
          { t: 87, y: 60.0 },
          { t: 88, y: 60.0 },
          { t: 89, y: 60.0 },
          { t: 90, y: 60.0 },
          { t: 91, y: 60.0 },
          { t: 92, y: 60.0 },
          { t: 93, y: 60.0 },
          { t: 94, y: 60.0 },
          { t: 95, y: 60.0 },
          { t: 96, y: 60.0 },
          { t: 97, y: 60.0 },
          { t: 98, y: 60.0 },
          { t: 99, y: 60.0 },
          { t: 100, y: 60.0 },
        ],
      },
      outputs: { gain: 10, tau: 2, dead: 39 },
      tolerance: 0.01,
    },
  ],
});

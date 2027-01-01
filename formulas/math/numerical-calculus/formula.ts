import { check, defineFormula, f, refuse } from 'formulast';
import {
  angleInput,
  clip,
  dust,
  type Fn,
  LIMIT,
  Meter,
  num,
  oneCurve,
  paramsInput,
} from '../_shared/w2-expressions-numerics';
import {
  adaptive,
  derivative,
  divergesAt,
  findBlowup,
  type Integral,
  tailMass,
  tanhSinh,
  totalArea,
} from './numeric';

const opt = (label: string, help?: string) => f.optional(f.number({ label, help }));
const lim = (label: string, def: number, when: Record<string, string[]>, help?: string) =>
  f.number({ label, min: -LIMIT, max: LIMIT, default: def, when, help });
const INTEGRAL = { mode: ['both', 'integral'] };

const TOL = { normal: 1e-10, tight: 1e-12, loose: 1e-6 };

export default defineFormula({
  title: 'Numerical calculus',
  summary:
    'Computes the definite integral of an expression and its derivative at a point, with error estimates.',
  about:
    'Type a function of one variable, such as exp(-x^2) or f(t) = t sin(t). The integral uses adaptive Gauss–Kronrod quadrature, which spends more effort where the curve is hard, and falls back to tanh-sinh quadrature for integrable blow-ups at an endpoint like 1/sqrt(x). Limits may run to infinity. The derivative comes from central differences refined by Richardson extrapolation, or one-sided differences at the edge of the domain. Error figures are estimates. Integrals that clearly diverge are refused. Very narrow spikes and rapid oscillation can defeat any numerical method, so check whether the result converged.',
  tags: [
    'definite integral',
    'derivative',
    'numerical integration',
    'area under the curve',
    'slope at a point',
    'second derivative',
    'how to find the integral',
    'what is the derivative at x',
    'improper integral',
    'calculus',
  ],
  equation:
    '∫ f(x) dx from a to b ≈ Σ wᵢ f(xᵢ)\nf′(x) ≈ [f(x + h) − f(x − h)] ÷ 2h\nf″(x) ≈ [f(x + h) − 2f(x) + f(x − h)] ÷ h²',
  sources: [
    {
      title:
        'R. Piessens et al., QUADPACK: A Subroutine Package for Automatic Integration (Springer, 1983)',
    },
    {
      title:
        'H. Takahasi and M. Mori, Double exponential formulas for numerical integration (1974)',
    },
    {
      title:
        'C. J. F. Ridders, Accurate computation of F′(x) and F′(x) F″(x), Advances in Engineering Software 4 (1982) 75–76',
    },
  ],
  inputs: {
    expression: f.text({
      label: 'Function',
      maxLength: 300,
      help: 'For example exp(-x^2) or f(t) = t^2. Use ln for the natural log.',
    }),
    mode: f.choice({
      label: 'Compute',
      options: {
        both: 'Integral and derivative',
        integral: 'Integral only',
        derivative: 'Derivative only',
      },
      default: 'both',
    }),
    limits: f.choice({
      label: 'Limits',
      options: { finite: 'Finite', up: 'Up to +∞', down: 'From −∞', whole: '−∞ to +∞' },
      default: 'finite',
      when: INTEGRAL,
    }),
    lower: lim('Lower limit', 0, { ...INTEGRAL, limits: ['finite', 'up'] }),
    upper: lim('Upper limit', 1, { ...INTEGRAL, limits: ['finite', 'down'] }),
    at: lim(
      'Derivative at',
      1,
      { mode: ['both', 'derivative'] },
      'The point where the slope is measured.',
    ),
    accuracy: f.choice({
      label: 'Integral accuracy',
      options: { normal: '10 digits', tight: '12 digits', loose: '6 digits' },
      default: 'normal',
      advanced: true,
      when: INTEGRAL,
    }),
    constants: paramsInput(),
    angles: angleInput(),
  },
  outputs: {
    integral: opt('Definite integral'),
    integralError: opt('Estimated integral error'),
    converged: f.optional(
      f.boolean({
        label: 'Integral converged',
        help: 'Whether the requested accuracy was reached.',
      }),
    ),
    slope: opt('Derivative'),
    slopeError: opt('Estimated derivative error'),
    curvature: opt('Second derivative'),
    value: opt('Value at the point'),
    average: opt('Average value over the interval'),
    area: opt('Total area', 'The integral of |f(x)|, counting area below the axis as positive.'),
    tangent: f.optional(f.text({ label: 'Tangent line' })),
    method: f.text({ label: 'Method' }),
    note: f.optional(f.text({ label: 'Note' })),
    evaluations: f.hidden(f.integer({ label: 'Evaluations' })),
    variable: f.hidden(f.text({ label: 'Variable' })),
    mark: f.hidden(opt('Point')),
    curve: f.hidden(
      f.table({
        label: 'Curve',
        columns: {
          x: f.number({ label: 'x' }),
          y: opt('f(x)'),
          line: opt('Tangent'),
          low: opt('Area'),
          high: opt('integrated'),
        },
      }),
    ),
  },
  headline: { mode: { derivative: 'slope' } },
  chart: {
    type: 'band',
    table: 'curve',
    x: 'x',
    y: ['y', 'line'],
    bands: [['low', 'high']],
    lines: [{ x: 'mark' }],
  },
  compute: ({ expression, mode, limits, lower, upper, at, accuracy, constants, angles }) => {
    const meter = new Meter(44000);
    const c = oneCurve(expression, constants, meter, 'expression', angles === 'degrees');
    const { fn, name: v } = c;
    const doI = mode !== 'derivative';
    const doD = mode !== 'integral';
    const notes: string[] = [];
    const methods: string[] = [];

    let slope: ReturnType<typeof derivative> = null;
    let second: number | null = null;
    let value: number | null = null;
    const width = doI && limits === 'finite' ? Math.abs(upper - lower) : 0;
    if (doD) {
      value = fn(at);
      check(Number.isFinite(value), `The function has no finite value at ${v} = ${num(at)}.`, 'at');
      const hint = width > 0 ? Math.min(1, width) : 1;
      slope = derivative(fn, at, 1, hint);
      if (!slope) refuse(`The derivative can't be estimated at ${v} = ${num(at)}.`, 'at');
      check(
        !slope.vertical,
        `The curve looks vertical or jumps at ${v} = ${num(at)}, so it has no finite slope there. Try a nearby point.`,
        'at',
      );
      if (slope.kink)
        notes.push(
          `The slopes on either side of ${v} = ${num(at)} disagree, which suggests a corner or jump. The value shown averages them.`,
        );
      else if (slope.method.startsWith('One'))
        notes.push(
          `${v} = ${num(at)} is at the edge of the domain, so the derivative uses one side only.`,
        );
      else if (
        slope.error > 1e-3 * Math.abs(slope.value) &&
        slope.error * Math.max(Math.abs(at), hint) > 1e-6 * Math.abs(value)
      )
        notes.push(
          'The derivative estimate is rough. The curve may be jagged or change very quickly here.',
        );
      const s2 = slope.kink ? null : derivative(fn, at, 2, hint);
      if (s2 && s2.error <= 1e-2 * Math.max(1, Math.abs(s2.value))) second = s2.value;
    }

    let I: Integral | null = null;
    let sign = 1;
    let area: number | null = null;
    let over: [Fn, number, number] | null = null;
    const [a, b] = lower <= upper ? [lower, upper] : [upper, lower];
    if (doI) {
      const rel = TOL[accuracy];
      if (limits === 'finite') {
        if (a === b) I = { value: 0, error: 0, abs: 0, converged: true, method: 'Empty interval' };
        else {
          check(
            b - a > 1e-12 * Math.max(Math.abs(a), Math.abs(b)),
            'Those limits are too close together.',
            'upper',
          );
          sign = upper < lower ? -1 : 1;
          I = adaptive(fn, a, b, rel, meter, 16000, 120);
          if (!I.converged && I.bad === undefined) {
            const p = findBlowup(fn, a, b, I.worst);
            if (p !== null)
              refuse(
                `The integral appears to diverge near ${v} = ${num(p, 6)}. Choose limits that avoid that point.`,
                'expression',
              );
            const T = tanhSinh((x) => fn(x), a, b, rel, meter, 6000);
            if (T && (T.converged || T.error < I.error)) I = T;
          }
          over = [fn, a, b];
        }
      } else {
        // Map the infinite range onto a finite one.
        const g: Fn =
          limits === 'up'
            ? (t) => (t >= 1 ? 0 : tail(fn(lower + t / (1 - t)), 1 / (1 - t) ** 2))
            : limits === 'down'
              ? (t) => (t >= 1 ? 0 : tail(fn(upper - t / (1 - t)), 1 / (1 - t) ** 2))
              : (t) =>
                  Math.abs(t) >= 1 ? 0 : tail(fn(t / (1 - t * t)), (1 + t * t) / (1 - t * t) ** 2);
        const t0 = limits === 'whole' ? -1 : 0;
        over = [g, t0, 1];
        I = adaptive(g, t0, 1, rel, meter, 16000, 120);
        if (!I.converged && I.bad === undefined) {
          const start = limits === 'up' ? lower : limits === 'down' ? upper : 0;
          const dir = limits === 'down' ? -1 : 1;
          const rest = tailMass(fn, start, dir) + (limits === 'whole' ? tailMass(fn, 0, -1) : 0);
          check(
            rest < Infinity,
            'The integral appears to diverge: the function dies away too slowly toward infinity.',
            'limits',
          );
          check(
            limits === 'whole' || !divergesAt(fn, start, dir, 1),
            `The integral appears to diverge near ${v} = ${num(start, 6)}.`,
            'expression',
          );
          const T =
            limits === 'whole'
              ? tanhSinh(
                  (_, da, db) => {
                    // Keep precision in both tails.
                    const left = da < db;
                    const t = left ? da : db; // distance from the end in [0, 1]
                    const u = 1 - t;
                    const q = t * (2 - t);
                    return tail(fn(((left ? -1 : 1) * u) / q), (1 + u * u) / (q * q));
                  },
                  -1,
                  1,
                  rel,
                  meter,
                  6000,
                )
              : tanhSinh(
                  (_, da, db) =>
                    tail(fn(limits === 'up' ? lower + da / db : upper - da / db), 1 / (db * db)),
                  0,
                  1,
                  rel,
                  meter,
                  4000,
                );
          if (T && (T.converged || T.error < I.error)) I = T;
          if (!I.converged) I.error += rest;
          check(
            I.converged || I.error <= 0.02 * I.abs,
            'The integral did not settle over an infinite range. Oscillating or slowly fading tails need finite limits.',
            'limits',
          );
        }
        if (I.bad !== undefined)
          refuse(
            'The function is undefined or too large somewhere in this infinite range. Try finite limits.',
            'limits',
          );
      }
      if (I.bad !== undefined)
        refuse(
          `The function has no finite value at ${v} = ${num(I.bad, 6)}. Choose limits inside its domain.`,
          'lower',
        );
      check(
        Number.isFinite(I.value) && Number.isFinite(I.error),
        'The integral is too large to compute.',
        'expression',
      );
      check(
        I.converged || I.error <= 0.02 * I.abs,
        'The integral did not settle. It may diverge, or oscillate too fast over this range.',
        'expression',
      );
      I.value = dust(I.value, I.abs);
      area = I.abs;
      if (over) {
        const A = totalArea(over[0], over[1], over[2], I, rel, meter, 1500);
        area = A.area;
        if (A.rough && I.converged)
          notes.push(
            'The total area is approximate: the curve crosses zero in a way that was hard to follow.',
          );
      }
      if (!I.converged)
        notes.push(
          'The integral stopped short of the requested accuracy. Treat the last digits with care.',
        );
      methods.push(I.method);
    }
    if (slope) methods.push(slope.method);

    // Chart.
    let [x0, x1] = [a, b];
    if (!doI || (limits === 'finite' && a === b)) {
      const m = doI ? a : at;
      const w = Math.max(1, Math.abs(m) * 0.5);
      [x0, x1] = [m - w, m + w];
    } else if (limits !== 'finite') {
      const reach = reachOf(fn, limits, lower, upper);
      x0 = limits === 'up' ? lower : limits === 'down' ? upper - reach : -reach;
      x1 = limits === 'down' ? upper : limits === 'up' ? lower + reach : reach;
    }
    const [i0, i1] = [x0, x1];
    if (doD && doI) {
      const w = x1 - x0;
      if (at >= x0 - w && at <= x1 + w) {
        if (at <= x0) x0 = at - 0.1 * w;
        if (at >= x1) x1 = at + 0.1 * w;
      }
    }
    const N = 120;
    const xsAt = Array.from({ length: N + 1 }, (_, i) => (i === N ? x1 : x0 + ((x1 - x0) * i) / N));
    if (doI) for (const e of [i0, i1]) if (!xsAt.includes(e)) xsAt.push(e);
    if (doD && at > x0 && at < x1 && !xsAt.includes(at)) xsAt.push(at);
    xsAt.sort((p, q) => p - q);
    const ys = xsAt.map(fn);
    const fin = ys.filter((y) => Number.isFinite(y) && Math.abs(y) < 1e100);
    const sorted = fin.map(Math.abs).sort((p, q) => p - q);
    const cap =
      sorted.length &&
      sorted[sorted.length - 1] > 30 * sorted[Math.floor(sorted.length * 0.9)] &&
      sorted[Math.floor(sorted.length * 0.9)] > 0
        ? 3 * sorted[Math.floor(sorted.length * 0.9)]
        : 1e100;
    const shown = fin.filter((y) => Math.abs(y) <= cap);
    const lo = Math.min(0, ...shown);
    const hi = Math.max(0, ...shown);
    const pad = (hi - lo) * 0.1 || 1;
    const span = (x1 - x0) * 0.2;
    const rows = xsAt.map((x, i) => {
      const y = Number.isFinite(ys[i]) && Math.abs(ys[i]) <= cap ? ys[i] : null;
      let line: number | null = null;
      if (slope && value !== null && Math.abs(x - at) <= span) {
        const t = value + slope.value * (x - at);
        if (t >= lo - pad && t <= hi + pad) line = t;
      }
      const under = doI && y !== null && x >= i0 && x <= i1 && i1 > i0 ? y : null;
      return {
        x,
        y,
        line,
        low: under === null ? null : Math.min(0, under),
        high: under === null ? null : Math.max(0, under),
      };
    });

    const tangent =
      slope && value !== null
        ? `y = ${num(value, 6)} ${slope.value < 0 ? '−' : '+'} ${num(Math.abs(slope.value), 6)}(${v}${at === 0 ? '' : ` ${at < 0 ? '+' : '−'} ${num(Math.abs(at), 8)}`})`
        : null;
    return {
      integral: I ? sign * I.value + 0 : null,
      integralError: I ? I.error : null,
      converged: I ? I.converged : null,
      slope: slope ? slope.value : null,
      slopeError: slope ? slope.error : null,
      curvature: second,
      value,
      average: I && limits === 'finite' && b > a ? I.value / (b - a) : null,
      area,
      tangent,
      method: methods.join('; '),
      note: notes.length ? clip(notes.join(' '), 600) : null,
      evaluations: meter.calls,
      variable: v,
      mark: doD && at >= x0 && at <= x1 ? at : null,
      curve: rows,
    };
  },
  checks: {
    'Errors are not negative': (o) => (o.integralError ?? 0) >= 0 && (o.slopeError ?? 0) >= 0,
    'Requested results are present': (o, i) =>
      (i.mode === 'derivative') === (o.integral === null) &&
      (i.mode === 'integral') === (o.slope === null),
    'Total area is at least the integral': (o) =>
      o.integral === null ||
      (o.area ?? 0) + 1e-9 * Math.abs(o.integral) + (o.integralError ?? 0) >= Math.abs(o.integral),
  },
  probes: [
    { expression: 'sin(200x) + x', lower: 0, upper: 10, accuracy: 'tight' },
    { expression: '1/sqrt(abs(x - 0.3))', lower: 0, upper: 1, accuracy: 'tight' },
    { expression: 'floor(10x)', at: 1.05, lower: 0, upper: 10, accuracy: 'tight' },
    { expression: 'sin(x)/x', limits: 'up', lower: 0, accuracy: 'tight' },
    {
      expression: 'sin(x)*cos(3x)+exp(-x^2)*atan(x)+sqrt(abs(x))+sin(7x)/x^2',
      lower: 0.1,
      upper: 50,
      accuracy: 'tight',
    },
    { expression: 'exp(x)', lower: -1e12, upper: 1e12 },
    { expression: '1/x', lower: -1, upper: 2 },
  ],
  refusals: [
    { inputs: { expression: '1/x', mode: 'integral', lower: -1, upper: 2 }, message: 'diverge' },
    {
      inputs: { expression: 'sqrt(x)', mode: 'integral', lower: -1, upper: 1 },
      message: 'no finite value',
    },
  ],
  examples: [
    {
      title: 'Damped oscillation',
      inputs: { expression: '12 exp(-0.3t) sin(2t)', lower: 0, upper: 5, at: 1 },
      outputs: {
        integral: 7.073429588058762,
        converged: true,
        slope: -9.82398658230709,
        average: 1.4146859176117523,
      },
      tolerance: 1e-8,
    },
    {
      title: 'Bell curve area',
      inputs: { expression: 'exp(-x^2)', mode: 'integral', lower: 0, upper: 2, accuracy: 'tight' },
      outputs: { integral: 0.8820813907624215, slope: null },
      tolerance: 1e-10,
    },
    {
      title: 'Slope of x^x',
      inputs: { expression: 'x^x', mode: 'derivative', at: 2 },
      outputs: { integral: null, slope: 6.772588722174213, value: 4 },
      tolerance: 1e-8,
    },
    {
      title: 'Blow-up at an endpoint',
      inputs: { expression: '1/sqrt(x)', mode: 'integral', lower: 0, upper: 1 },
      outputs: { integral: 2, converged: true },
      tolerance: 1e-9,
    },
    {
      title: 'Up to infinity',
      inputs: { expression: 'x^3 exp(-x)', mode: 'integral', limits: 'up', lower: 0 },
      outputs: { integral: 6, average: null },
      tolerance: 1e-8,
    },
    {
      title: 'From minus infinity',
      inputs: { expression: 'exp(x/2)', mode: 'integral', limits: 'down', upper: 0 },
      outputs: { integral: 2 },
      tolerance: 1e-8,
    },
    {
      title: 'Whole normal distribution',
      inputs: { expression: 'exp(-x^2/2)/sqrt(2 pi)', mode: 'integral', limits: 'whole' },
      outputs: { integral: 1 },
      tolerance: 1e-8,
    },
    {
      title: 'Cancelling lobes',
      inputs: {
        expression: 'sin(x)',
        mode: 'integral',
        lower: -Math.PI,
        upper: Math.PI,
      },
      outputs: { integral: 0, area: 4 },
      tolerance: 1e-9,
    },
    {
      title: 'Reversed limits',
      inputs: { expression: 'x^2', lower: 3, upper: 0, at: 3 },
      outputs: { integral: -9, slope: 6, curvature: 2, tangent: 'y = 9 + 6(x − 3)' },
      tolerance: 1e-8,
    },
    {
      title: 'Degrees and a constant',
      inputs: {
        expression: 'a cos(x)',
        lower: 0,
        upper: 90,
        at: 30,
        constants: 'a = 3',
        angles: 'degrees',
      },
      outputs: { integral: 171.88733853924697, slope: -0.026179938779915167 },
      tolerance: 1e-8,
    },
  ],
});

/** A transformed value; an exact zero stays zero however large the weight. */
const tail = (y: number, w: number) => (y === 0 ? 0 : y * w);

/** How far out an infinite integral is worth drawing. */
function reachOf(fn: Fn, limits: string, lower: number, upper: number) {
  const start = limits === 'up' ? lower : limits === 'down' ? upper : 0;
  const dir = limits === 'down' ? -1 : 1;
  const size = (d: number) => {
    const p = Math.abs(fn(start + dir * d));
    const q = limits === 'whole' ? Math.abs(fn(-d)) : 0;
    return Math.max(Number.isFinite(p) ? p : 0, Number.isFinite(q) ? q : 0);
  };
  let peak = 0;
  for (let d = 0.01; d < 1e6; d *= 1.5) peak = Math.max(peak, size(d) * d);
  for (let d = 0.5; d < 1e6; d *= 1.5)
    if (size(d) * d < 0.02 * peak && size(d * 2) * d < 0.02 * peak) return d;
  return 10;
}

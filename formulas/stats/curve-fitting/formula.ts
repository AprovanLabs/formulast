import { check, defineFormula, f, mean, refuse, steps } from 'formulast';
import { tIsf } from 'formulast/lib/stats';
import { type Fit, fitGrowth, fitLogarithmic, fitPolynomial, type Kind } from './fit';

const BIG = 1e12;
const MAX_POINTS = 400;
const CURVE_POINTS = 80;

const value = (label: string, help?: string) => f.number({ label, help, min: -BIG, max: BIG });
const out = (label: string, help?: string) => f.number({ label, help });
const maybe = (label: string, help?: string) => f.optional(out(label, help));
const pts = (rows: number[][]) => rows.map(([x, y]) => ({ x, y }));

const NAMES: Record<Kind, string> = {
  linear: 'Linear',
  polynomial: 'Polynomial',
  exponential: 'Exponential',
  logarithmic: 'Logarithmic',
  power: 'Power',
};
const nameOf = (m: Fit) =>
  m.kind === 'polynomial' ? `Polynomial, degree ${m.degree}` : NAMES[m.kind];
const needsPositiveX = (k: Kind) => k === 'logarithmic' || k === 'power';

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const num = (v: number, digits = 5) => String(Number(v.toPrecision(digits)));

/** Writes Σ cᵢ·termᵢ with signs between terms. */
function sumText(c: number[], term: (i: number) => string, digits: number) {
  let s = '';
  c.forEach((v, i) => {
    const mag = num(Math.abs(v), digits);
    const body = i === 0 ? mag : `${mag}${term(i)}`;
    if (i === 0) s = (v < 0 ? '−' : '') + body;
    else s += ` ${v < 0 ? '−' : '+'} ${body}`;
  });
  return s;
}
const power = (v: string, i: number) => (i === 1 ? v : v + SUP[i]);

const minus = (shift: number) => `(x ${shift < 0 ? '+' : '−'} ${Math.abs(shift)})`;

/** Evaluates a curve from its coefficients, measured from x0 when given. */
function evalAt(kind: Kind, c: number[], x: number, x0: number | null) {
  const [a, b] = c;
  if (kind === 'exponential') return a * Math.exp(b * (x - (x0 ?? 0)));
  if (kind === 'power') return a * (x / (x0 ?? 1)) ** b;
  if (kind === 'logarithmic') return a + b * Math.log(x / (x0 ?? 1));
  let y = 0;
  for (let i = c.length - 1; i >= 0; i--) y = y * (x - (x0 ?? 0)) + c[i];
  return y;
}

function write(kind: Kind, c: number[], x0: number | null, d: number) {
  const [a, b] = c;
  const ratio = x0 === null ? 'x' : `x/${x0}`;
  switch (kind) {
    case 'exponential':
      return `y = ${num(a, d)}·e^(${num(b, d)}${x0 === null ? 'x' : minus(x0)})`;
    case 'power':
      return `y = ${num(a, d)}·${x0 === null ? 'x' : `(${ratio})`}^${b < 0 ? `(${num(b, d)})` : num(b, d)}`;
    case 'logarithmic':
      return `y = ${sumText(c, () => `·ln(${ratio})`, d)}`;
  }
  return `y = ${sumText(c, (i) => (x0 === null ? power('x', i) : `·${power(minus(x0), i)}`), d)}`;
}

const FORMS: Record<Kind, string> = {
  linear: 'a + b(x − x0)',
  polynomial: 'c₀ + c₁(x − x0) + …',
  exponential: 'a·e^(b(x − x0))',
  logarithmic: 'a + b·ln(x/x0)',
  power: 'a·(x/x0)^b',
};

/** Writes the curve with the fewest digits that keep it close to the fitted one. */
function equationOf(m: Fit, xs: number[], spread: number) {
  const drift = (c: number[], x0: number | null, digits: number) => {
    const r = c.map((v) => Number(v.toPrecision(digits)));
    let worst = 0;
    for (const x of xs) worst = Math.max(worst, Math.abs(evalAt(m.kind, r, x, x0) - m.at(x)));
    return Number.isNaN(worst) ? Infinity : worst / spread;
  };
  const poly = m.kind === 'linear' || m.kind === 'polynomial';
  const growth = m.kind === 'exponential' || m.kind === 'power';
  const usable = m.coef.every(Number.isFinite) && (!growth || m.coef[0] > 1e-300);
  const raw = (d: number) => ({ text: write(m.kind, m.coef, null, d), coef: m.coef, x0: null });
  const { c, coef } = m.centered;
  if (usable) {
    for (const d of poly ? [5, 7] : [5]) if (drift(m.coef, null, d) <= 0.01) return raw(d);
    // Measuring from x0 only helps when the offset of x is what costs precision.
    if (!poly && drift(coef, c, 5) > 0.5 * drift(m.coef, null, 5))
      return raw([7, 9, 12].find((k) => drift(m.coef, null, k) <= 0.01) ?? 12);
  }
  const d = [5, 7, 9, 12].find((k) => drift(coef, c, k) <= 0.01) ?? 12;
  return { text: write(m.kind, coef, c, d), coef, x0: c };
}

interface Scored {
  m: Fit;
  sse: number;
  r2: number;
  adj: number;
  rmse: number;
  se: number;
  aicc: number | null;
}

function score(m: Fit, xs: number[], ys: number[], sst: number): Scored {
  const n = xs.length;
  const p = m.coef.length;
  let sse = 0;
  for (let i = 0; i < n; i++) sse += (ys[i] - m.at(xs[i])) ** 2;
  if (sse <= sst * 1e-24) sse = 0;
  const r2 = 1 - sse / sst;
  const k = p + 1;
  // A perfect fit has no finite log-likelihood, so its error is floored.
  const aicc =
    n > k + 1
      ? n * Math.log(Math.max(sse, sst * 1e-20) / n) + 2 * k + (2 * k * (k + 1)) / (n - k - 1)
      : null;
  return {
    m,
    sse,
    r2,
    adj: 1 - ((1 - r2) * (n - 1)) / (n - p),
    rmse: Math.sqrt(sse / n),
    se: Math.sqrt(sse / (n - p)),
    aicc,
  };
}

/** Fits one model, or says why it can't be fitted. */
function attempt(
  kind: Kind,
  degree: number,
  xs: number[],
  ys: number[],
  distinct: number,
): Fit | string {
  const p = kind === 'polynomial' ? degree + 1 : 2;
  if (xs.length <= p) return `needs at least ${p + 1} points`;
  if (distinct < p) return `needs at least ${p} different x values`;
  if (needsPositiveX(kind) && xs.some((x) => x <= 0)) return 'needs every x above zero';
  if ((kind === 'exponential' || kind === 'power') && ys.some((y) => y <= 0))
    return 'needs every y above zero';
  const m =
    kind === 'linear'
      ? fitPolynomial(xs, ys, 1)
      : kind === 'polynomial'
        ? fitPolynomial(xs, ys, degree)
        : kind === 'logarithmic'
          ? fitLogarithmic(xs, ys)
          : fitGrowth(kind, xs, ys);
  if (!m?.centered.coef.every(Number.isFinite)) return 'can’t be fitted reliably to these values';
  return m;
}

const growth = pts([
  [1, 410],
  [2, 455],
  [3, 540],
  [4, 590],
  [5, 705],
  [6, 760],
  [7, 905],
  [8, 1010],
  [9, 1180],
  [10, 1290],
  [11, 1530],
  [12, 1700],
  [13, 2010],
  [14, 2240],
]);
const lamp = pts([
  [1.309, 2.138],
  [1.471, 3.421],
  [1.49, 3.597],
  [1.565, 4.34],
  [1.611, 4.882],
  [1.68, 5.66],
]);
const practice = pts([
  [1, 21],
  [2, 34],
  [3, 43],
  [5, 52],
  [8, 63],
  [12, 70],
  [20, 81],
  [30, 88],
  [45, 97],
  [60, 101],
]);
const valley = pts([
  [-4, 30.5],
  [-3, 17.2],
  [-2, 8.1],
  [-1, 3.4],
  [0, 1.9],
  [1, 5.2],
  [2, 11.8],
  [3, 22.9],
  [4, 37.6],
  [5, 56.1],
]);
const decay = pts([
  [0, 98],
  [1, 81],
  [2, 70],
  [3, 57],
  [4, 49],
  [5, 40],
  [6, 35],
  [8, 24],
  [10, 17],
  [12, 12.5],
]);
const noisy = Array.from({ length: MAX_POINTS }, (_, i) => ({
  x: 1 + i / 10,
  y: 20 + 5 * Math.sqrt(i) + 15 * Math.sin(i * 12.9898),
}));

export default defineFormula({
  title: 'Curve fitting',
  summary:
    'Fits linear, polynomial, exponential, logarithmic, and power curves to paired data and ranks them.',
  about:
    'Every curve is fitted by least squares on the original scale of y, including the exponential and power curves, so R², adjusted R², error, and AICc are comparable across models. Automatic mode picks the curve with the lowest AICc, which penalizes extra coefficients, or the highest adjusted R². AICc needs at least three more points than coefficients; with fewer, ranking falls back to adjusted R². The prediction interval covers one new observation and assumes independent errors of constant spread; for exponential and power curves it is a linear approximation. Curves that fit about equally well can disagree sharply outside your data, so prefer a shape that makes sense for what you measured. When x lies far from zero, as with calendar years, the equation is measured from a reference point x0 to keep it accurate.',
  tags: [
    'curve fit',
    'best fit curve',
    'polynomial regression',
    'exponential regression',
    'logarithmic regression',
    'power regression',
    'nonlinear regression',
    'trendline',
    'aicc',
    'which curve fits my data',
  ],
  equation:
    'Linear: y = a + bx\nPolynomial: y = c₀ + c₁x + … + c_d x^d\nExponential: y = a·e^(bx)\nLogarithmic: y = a + b·ln(x)\nPower: y = a·x^b\nR² = 1 − SSE ÷ SST\nAdjusted R² = 1 − (1 − R²)(n − 1) ÷ (n − p)\nAICc = n·ln(SSE ÷ n) + 2k + 2k(k + 1) ÷ (n − k − 1), k = p + 1\nPrediction interval = ŷ ± t·s·√(1 + h)',
  sources: [
    {
      title: 'NIST Statistical Reference Datasets, nonlinear least squares (Daniel and Wood)',
      url: 'https://www.itl.nist.gov/div898/strd/nls/data/daniel_wood.shtml',
    },
    {
      title: 'NIST Statistical Reference Datasets, linear least squares',
      url: 'https://www.itl.nist.gov/div898/strd/lls/lls.shtml',
    },
    {
      title: 'Hurvich and Tsai (1989), Regression and time series model selection in small samples',
      url: 'https://doi.org/10.1093/biomet/76.2.297',
    },
  ],
  inputs: {
    points: f.table({
      label: 'Data points',
      columns: { x: value('x'), y: value('y') },
      min: 3,
      max: MAX_POINTS,
    }),
    model: f.choice({
      label: 'Curve',
      default: 'auto',
      options: { auto: 'Best fit (compare all)', ...NAMES },
    }),
    degree: f.integer({
      label: 'Polynomial degree',
      min: 2,
      max: 6,
      default: 2,
      when: { model: ['auto', 'polynomial'] },
      follows: { model: { auto: { label: 'Highest polynomial degree to try', default: 3 } } },
    }),
    predictAt: f.optional(value('Predict y at x', 'Leave empty to skip the prediction.')),
    rankBy: f.choice({
      label: 'Rank curves by',
      default: 'aicc',
      advanced: true,
      options: { aicc: 'AICc (lower is better)', adjusted: 'Adjusted R² (higher is better)' },
    }),
    level: f.percent({
      label: 'Prediction interval level',
      min: 50,
      max: 99.9,
      default: 95,
      advanced: true,
    }),
  },
  outputs: {
    curve: f.text({ label: 'Fitted equation' }),
    chosen: f.text({ label: 'Curve used' }),
    predicted: maybe('Predicted y'),
    predictedLow: maybe('Prediction interval, lower'),
    predictedHigh: maybe('Prediction interval, upper'),
    rSquared: out(
      'R²',
      'Share of the variation in y the curve accounts for, on the original scale.',
    ),
    adjustedRSquared: out('Adjusted R²'),
    aicc: maybe(
      'AICc',
      'Corrected Akaike information criterion. Only differences between curves on the same data matter.',
    ),
    rmse: out('Root mean squared error'),
    residualError: out('Residual standard error'),
    converged: f.boolean({
      label: 'Fit converged',
      help: 'Whether the least-squares search settled. For exponential and power curves this is the best minimum found, which is not a proof of the global one.',
    }),
    note: f.optional(f.text({ label: 'Note' })),
    coefficients: f.table({
      label: 'Coefficients',
      columns: { name: f.text({ label: 'Coefficient' }), value: out('Value') },
    }),
    comparison: f.table({
      label: 'Comparison of curves',
      columns: {
        model: f.text({ label: 'Curve' }),
        rSquared: out('R²'),
        adjustedRSquared: out('Adjusted R²'),
        aicc: maybe('AICc'),
        weight: f.optional(f.percent({ label: 'Akaike weight', decimals: 1 })),
        rmse: out('RMSE'),
      },
    }),
    residuals: f.table({
      label: 'Fitted values and residuals',
      max: MAX_POINTS,
      columns: {
        x: out('x'),
        y: out('Observed y'),
        fit: out('Fitted y'),
        residual: out('Residual'),
      },
    }),
    chart: f.hidden(
      f.table({
        label: 'Chart data',
        max: MAX_POINTS + CURVE_POINTS + 1,
        columns: { x: out('x'), y: maybe('Observed'), fit: out('Fitted curve') },
      }),
    ),
  },
  chart: {
    type: 'scatter',
    table: 'chart',
    x: 'x',
    y: ['y'],
    trend: 'fit',
    lines: [{ x: 'predictAt' }],
  },
  compute: ({ points, model, degree, predictAt, rankBy, level }) => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const n = xs.length;
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const distinct = new Set(xs).size;
    check(
      distinct > 1 && hi - lo > 1e-12 * Math.max(Math.abs(lo), Math.abs(hi)),
      'The x values are all the same. Enter points with different x values.',
      'points',
    );
    const my = mean(ys);
    const sst = ys.reduce((t, y) => t + (y - my) ** 2, 0);
    check(
      sst > n * (1e-13 * Math.abs(my)) ** 2 && sst > 1e-200,
      'The y values are all the same, so there is no curve to fit.',
      'points',
    );
    const spread = Math.sqrt(sst / n);

    const auto = model === 'auto';
    const top = auto ? degree : Math.max(3, model === 'polynomial' ? degree : 3);
    const tries: [Kind, number][] = [['linear', 1]];
    for (let d = 2; d <= top; d++) tries.push(['polynomial', d]);
    tries.push(['exponential', 0], ['logarithmic', 0], ['power', 0]);

    const fits: Scored[] = [];
    const skipped: string[] = [];
    for (const [kind, d] of tries) {
      const m = attempt(kind, d, xs, ys, distinct);
      const mine = kind === model && (kind !== 'polynomial' || d === degree);
      if (typeof m === 'string') {
        if (mine) refuse(`The ${NAMES[kind].toLowerCase()} curve ${m}.`, 'points');
        if (kind !== 'polynomial') skipped.push(`${NAMES[kind]} ${m}`);
        continue;
      }
      fits.push(score(m, xs, ys, sst));
    }
    check(fits.length, 'No curve could be fitted to these points.', 'points');

    const notes: string[] = [];
    const useAicc = rankBy === 'aicc' && fits.some((s) => s.aicc !== null);
    if (rankBy === 'aicc' && !useAicc)
      notes.push('Too few points for AICc, so curves are ranked by adjusted R².');
    const key = (s: Scored) => (useAicc ? (s.aicc ?? Infinity) : -s.adj);
    // Near-ties go to the simpler curve.
    fits.sort((a, b) => {
      const d = key(a) - key(b);
      if (Math.abs(d) <= 1e-9 || Number.isNaN(d)) return a.m.coef.length - b.m.coef.length;
      return d;
    });

    const best = auto
      ? fits[0]
      : fits.find((s) => s.m.kind === model && (model !== 'polynomial' || s.m.degree === degree))!;
    const m = best.m;

    let predicted: number | null = null;
    let half = 0;
    if (predictAt !== null) {
      check(
        !needsPositiveX(m.kind) || predictAt > 0,
        `A ${NAMES[m.kind].toLowerCase()} curve needs x above zero.`,
        'predictAt',
      );
      predicted = m.at(predictAt);
      half =
        tIsf((1 - level / 100) / 2, n - m.coef.length) *
        best.se *
        Math.sqrt(1 + m.lever(predictAt));
      check(
        Number.isFinite(predicted - half) &&
          Number.isFinite(predicted + half) &&
          Math.abs(predicted) + half < 1e100,
        'The curve runs off to enormous values at that x. Choose an x closer to your data.',
        'predictAt',
      );
      if (predictAt < lo || predictAt > hi)
        notes.push(
          'The prediction lies outside the range of your x values, where curves are least reliable.',
        );
    }
    if (!m.settled)
      notes.push('The search did not settle on a clear minimum, so treat this fit with caution.');
    const eq = equationOf(m, xs, spread);
    const coefficients = eq.coef.map((v, i) => ({
      name: m.kind === 'polynomial' ? `c${i}` : i ? 'b' : 'a',
      value: v,
    }));
    if (eq.x0 !== null) {
      coefficients.push({ name: 'x0', value: eq.x0 });
      notes.push(
        `The coefficients describe y = ${FORMS[m.kind]}, measured from x0 to keep them accurate.`,
      );
    }
    if (auto && skipped.length) notes.push(`Left out: ${skipped.join('; ')}.`);

    const floor = Math.min(...fits.map((s) => s.aicc ?? Infinity));
    const raw = fits.map((s) => (s.aicc === null ? 0 : Math.exp((floor - s.aicc) / 2)));
    const total = raw.reduce((t, v) => t + v, 0);

    const residuals = xs
      .map((x, i) => {
        const fit = m.at(x);
        return { x, y: ys[i], fit, residual: ys[i] - fit };
      })
      .sort((a, b) => a.x - b.x);
    // Extend the drawn curve to a nearby prediction.
    const reach =
      predictAt !== null && predictAt >= lo - (hi - lo) && predictAt <= hi + (hi - lo)
        ? predictAt
        : lo;
    const chart: { x: number; y: number | null; fit: number }[] = residuals.map(
      ({ x, y, fit }) => ({ x, y, fit }),
    );
    for (const x of steps(Math.min(lo, reach), Math.max(hi, reach), CURVE_POINTS)) {
      const fit = m.at(x);
      if (Number.isFinite(fit)) chart.push({ x, y: null, fit });
    }
    chart.sort((a, b) => a.x - b.x);

    return {
      curve: eq.text,
      chosen: nameOf(m),
      predicted,
      predictedLow: predicted === null ? null : predicted - half,
      predictedHigh: predicted === null ? null : predicted + half,
      rSquared: best.r2,
      adjustedRSquared: best.adj,
      aicc: best.aicc,
      rmse: best.rmse,
      residualError: best.se,
      converged: m.settled,
      note: notes.length ? notes.join(' ') : null,
      coefficients,
      comparison: fits.map((s, i) => ({
        model: nameOf(s.m),
        rSquared: s.r2,
        adjustedRSquared: s.adj,
        aicc: s.aicc,
        weight: s.aicc === null ? null : (100 * raw[i]) / total,
        rmse: s.rmse,
      })),
      residuals,
      chart,
    };
  },
  checks: {
    'R² is at most 1 and adjusted R² is no larger': (o) =>
      o.comparison.every((r) => r.rSquared <= 1 && r.adjustedRSquared <= r.rSquared + 1e-12),
    'The prediction lies inside its interval': (o) =>
      o.predicted === null || (o.predictedLow! <= o.predicted && o.predicted <= o.predictedHigh!),
    'Automatic mode uses the top-ranked curve': (o, i) =>
      i.model !== 'auto' || o.comparison[0].model === o.chosen,
    'Every point has a fitted value': (o, i) => o.residuals.length === i.points.length,
  },
  probes: [
    { points: noisy, degree: 6 },
    { points: noisy.map((p) => ({ x: p.x, y: 50 + 40 * Math.sin(p.x * 78.233) })), degree: 6 },
    {
      points: pts([
        [1e-9, 1e-9],
        [1, 1],
        [1e12, 1e12],
        [5, 3],
        [7, 1e11],
        [9, 2],
      ]),
    },
    {
      points: pts([
        [2000, 1],
        [2001, 2.1],
        [2002, 3.9],
        [2003, 8.2],
        [2004, 15.8],
        [2005, 33],
      ]),
      predictAt: 2006,
    },
  ],
  examples: [
    {
      title: 'Monthly newsletter subscribers',
      inputs: { points: growth, predictAt: 16 },
      outputs: {
        chosen: 'Exponential',
        coefficients: [{ value: 353.6992359 }, { value: 0.1321832967 }],
        rSquared: 0.9987283641,
        adjustedRSquared: 0.9986223945,
        aicc: 92.57773964,
        rmse: 20.21344231,
        predicted: 2931.822973,
        predictedLow: 2856.787711,
        predictedHigh: 3006.858234,
      },
      tolerance: 1e-5,
    },
    {
      title: 'Lamp filament energy (NIST Daniel–Wood)',
      inputs: { points: lamp, model: 'power' },
      outputs: {
        coefficients: [{ value: 0.76886226176 }, { value: 3.8604055871 }],
        residualError: 0.032853114039,
        comparison: [
          { model: 'Power' },
          { model: 'Exponential' },
          { model: 'Linear' },
          { model: 'Polynomial, degree 2' },
          { model: 'Logarithmic' },
          { model: 'Polynomial, degree 3' },
        ],
      },
    },
    {
      title: 'Practice score over sessions',
      inputs: { points: practice, predictAt: 50 },
      outputs: {
        chosen: 'Logarithmic',
        coefficients: [{ value: 20.87732508 }, { value: 19.81840682 }],
        aicc: 1.111201863,
        predicted: 98.40738851,
        predictedLow: 96.54659263,
        predictedHigh: 100.2681844,
      },
      tolerance: 1e-6,
    },
    {
      title: 'U-shaped cost curve',
      inputs: { points: valley, model: 'polynomial', degree: 2, predictAt: 2.5, level: 90 },
      outputs: {
        coefficients: [{ value: 2.143636364 }, { value: 0.8974242424 }, { value: 1.985606061 }],
        adjustedRSquared: 0.9998686059,
        predicted: 16.79723485,
        predictedLow: 16.38306664,
        predictedHigh: 17.21140306,
      },
    },
    {
      title: 'Same curve ranked by adjusted R²',
      inputs: { points: valley, rankBy: 'adjusted' },
      outputs: {
        chosen: 'Polynomial, degree 3',
        adjustedRSquared: 0.9998976538,
        aicc: -14.69420033,
      },
    },
    {
      title: 'Decay from time zero',
      inputs: { points: decay, model: 'exponential', predictAt: 15 },
      outputs: {
        coefficients: [{ value: 97.58252945 }, { value: -0.1742976471 }],
        predicted: 7.143720863,
        predictedLow: 5.318393797,
        predictedHigh: 8.969047929,
      },
    },
    {
      title: 'Three points on a line',
      inputs: {
        points: pts([
          [0, 1],
          [1, 3],
          [2, 5],
        ]),
        predictAt: 4,
      },
      outputs: { chosen: 'Linear', curve: 'y = 1 + 2x', rSquared: 1, aicc: null, predicted: 9 },
    },
  ],
  refusals: [
    {
      inputs: {
        points: pts([
          [1, 1],
          [1, 2],
          [1, 3],
        ]),
      },
      message: 'all the same',
    },
    { inputs: { points: valley, model: 'logarithmic' }, message: 'every x above zero' },
    { inputs: { points: lamp, model: 'polynomial', degree: 5 }, message: 'at least 7 points' },
  ],
});

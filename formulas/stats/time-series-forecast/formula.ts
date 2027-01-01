import {
  addDays,
  addMonths,
  check,
  defineFormula,
  f,
  MONTHS,
  mean,
  parseDate,
  refuse,
} from 'formulast';
import { normIsf } from 'formulast/lib/stats';
import {
  type Fitted,
  type Fixed,
  finish,
  forecast,
  paramCount,
  type Shape,
  search,
  seasonalPattern,
} from './ets';

const MAX_N = 200;
const MAX_H = 60;
/** Filter steps the search may spend in all. */
const WORK = 12000;

const MODELS = {
  simple: 'Simple smoothing',
  holt: 'Holt linear trend',
  damped: 'Damped trend',
  seasonal: 'Seasonal, no trend',
  holtWinters: 'Holt-Winters',
  holtWintersDamped: 'Holt-Winters, damped trend',
};
type Model = keyof typeof MODELS;
const SHAPES: Record<Model, [Shape['trend'], boolean]> = {
  simple: ['none', false],
  holt: ['add', false],
  damped: ['damped', false],
  seasonal: ['none', true],
  holtWinters: ['add', true],
  holtWintersDamped: ['damped', true],
};
const ALL = Object.keys(MODELS) as Model[];
const TRENDED = ALL.filter((k) => SHAPES[k][0] !== 'none');
const SEASONAL = ALL.filter((k) => SHAPES[k][1]);

const out = (label: string, help?: string) => f.number({ label, help });
const maybe = (label: string, help?: string) => f.optional(out(label, help));
const weight = (label: string, when: Model[], help: string) =>
  f.optional(f.number({ label, help, min: 0, max: 1, advanced: true, when: { model: when } }));

const SPACING = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' };
type Spacing = keyof typeof SPACING;
const MONTH_STEP = { month: 1, quarter: 3, year: 12 };

function dateAt(start: string, spacing: Spacing, i: number) {
  if (spacing === 'day') return addDays(start, i);
  if (spacing === 'week') return addDays(start, 7 * i);
  return addMonths(start, MONTH_STEP[spacing] * i);
}
function labelAt(d: string, spacing: Spacing) {
  const { year, month, day } = parseDate(d);
  const mon = MONTHS[month - 1].slice(0, 3);
  if (spacing === 'year') return String(year);
  if (spacing === 'quarter') return `Q${Math.ceil(month / 3)} ${year}`;
  if (spacing === 'month') return `${mon} ${year}`;
  return `${mon} ${day}, ${String(year % 100).padStart(2, '0')}`;
}

function aiccOf(sse: number, n: number, p: number) {
  const k = p + 1;
  return n > k + 1 ? n * Math.log(sse) + 2 * k + (2 * k * (k + 1)) / (n - k - 1) : null;
}

const monthly = [
  349, 380, 386, 442, 467, 494, 515, 502, 460, 446, 422, 392, 394, 401, 458, 489, 543, 580, 587,
  605, 563, 541, 507, 479, 503, 533, 567, 616, 635, 682, 711, 699, 649, 646, 623, 588,
];
const steady = [
  127, 115, 117, 131, 117, 130, 117, 124, 114, 114, 113, 110, 120, 123, 127, 125, 137, 139, 137,
  128, 137, 140, 138, 143,
];
const rising = [
  107, 109, 115, 124, 126, 132, 145, 147, 157, 161, 162, 171, 175, 171, 175, 180, 193, 191, 196,
  204, 208, 211, 225, 233,
];
const slowing = [
  110, 119, 135, 144, 152, 155, 161, 164, 173, 174, 184, 186, 188, 195, 189, 192, 194, 199, 202,
  203, 198, 200, 198, 204, 202, 205, 210, 208, 211, 209,
];
const quarterly = [
  176, 233, 278, 205, 207, 252, 300, 233, 241, 270, 334, 260, 269, 311, 354, 293, 301, 341, 386,
  327, 321, 358, 413, 341,
];
const weekly = [
  82, 88, 91, 95, 104, 131, 118, 85, 86, 93, 99, 101, 136, 121, 80, 90, 94, 93, 108, 129, 124,
];
const long = Array.from(
  { length: MAX_N },
  (_, i) => 500 + 2 * i + 40 * Math.sin((2 * Math.PI * i) / 12) + 15 * Math.sin(i * 12.9898),
);

export default defineFormula({
  title: 'Time series forecast',
  summary:
    'Forecasts a time series with exponential smoothing, fitting trend and seasonality and giving prediction intervals.',
  about:
    'Exponential smoothing forecasts from a running level, with optional trend and seasonal effects, weighting recent values most. Smoothing parameters and starting states are chosen to minimize one-step errors, and automatic mode keeps the model with the lowest AICc. All models are additive, so seasonal swings are assumed to stay about the same size as the level changes. Prediction intervals follow the additive ETS formulas in Hyndman and Athanasopoulos and assume independent, normally distributed errors. They ignore uncertainty in the fitted parameters and in the choice of model, so real outcomes stray outside them more often than stated. Values must be evenly spaced with no gaps.',
  tags: [
    'exponential smoothing',
    'holt winters',
    'holt-winters',
    'ets',
    'forecasting',
    'damped trend',
    'seasonal forecast',
    'demand forecast',
    'prediction interval',
    'how to forecast sales',
  ],
  equation:
    'ŷ(t+h) = ℓ(t) + (φ + … + φʰ) b(t) + s(t+h−m·k)\ne(t) = y(t) − ŷ(t)\nℓ(t) = ℓ(t−1) + φb(t−1) + αe(t)\nb(t) = φb(t−1) + βe(t)\ns(t) = s(t−m) + γe(t)\nσ² = Σe² ÷ (T − p), p = number of parameters and initial states\nσₕ² = σ² [1 + Σⱼ (α + β(φ + … + φʲ) + γ·[m divides j])²], j = 1…h−1\nInterval = ŷ ± z·σₕ\nAICc = T·ln(Σe²) + 2k + 2k(k+1) ÷ (T − k − 1), k = p + 1',
  sources: [
    {
      title:
        'Hyndman and Athanasopoulos, Forecasting: Principles and Practice (3rd ed.), ch. 8 Exponential smoothing',
      url: 'https://otexts.com/fpp3/ets.html',
    },
    {
      title:
        'Hyndman, Koehler, Ord and Snyder (2008), Forecasting with Exponential Smoothing: The State Space Approach',
      url: 'https://doi.org/10.1007/978-3-540-71918-2',
    },
  ],
  inputs: {
    series: f.list({
      label: 'Values, oldest first',
      help: 'Evenly spaced observations with no gaps.',
      of: f.number({ label: 'Value', min: -1e12, max: 1e12 }),
      min: 5,
      max: MAX_N,
    }),
    horizon: f.integer({ label: 'Periods to forecast', min: 1, max: MAX_H, default: 6 }),
    season: f.integer({
      label: 'Periods per season',
      help: '12 for monthly data, 4 for quarterly, 7 for daily. Use 1 for no seasonality.',
      min: 1,
      max: 24,
      default: 1,
    }),
    model: f.choice({
      label: 'Model',
      default: 'auto',
      options: { auto: 'Automatic (lowest AICc)', ...MODELS },
    }),
    level: f.percent({ label: 'Prediction interval level', min: 50, max: 99.9, default: 95 }),
    start: f.optional(
      f.date({
        label: 'Date of first value',
        help: 'Optional. Labels the forecast with dates.',
        advanced: true,
      }),
    ),
    spacing: f.choice({
      label: 'Time between values',
      options: SPACING,
      default: 'month',
      advanced: true,
    }),
    alpha: weight('Level smoothing (α)', ALL, 'Leave empty to fit it from the data.'),
    beta: weight(
      'Trend smoothing (β)',
      TRENDED,
      'In state-space form, usually below α. Leave empty to fit it.',
    ),
    gamma: weight(
      'Seasonal smoothing (γ)',
      SEASONAL,
      'In state-space form, usually below 1 − α. Leave empty to fit it.',
    ),
    phi: f.optional(
      f.number({
        label: 'Damping (φ)',
        help: 'Leave empty to fit it between 0.8 and 0.98.',
        min: 0.5,
        max: 0.99,
        advanced: true,
        when: { model: ['damped', 'holtWintersDamped'] },
      }),
    ),
  },
  outputs: {
    next: out('Next period forecast'),
    nextLow: out('Next period, lower bound'),
    nextHigh: out('Next period, upper bound'),
    chosen: f.choice({ label: 'Model used', options: MODELS }),
    total: out('Total over the forecast'),
    fittedAlpha: out('Level smoothing (α)'),
    fittedBeta: maybe('Trend smoothing (β)'),
    fittedGamma: maybe('Seasonal smoothing (γ)'),
    fittedPhi: maybe('Damping (φ)'),
    rmse: out('One-step RMSE'),
    mae: out('One-step mean absolute error'),
    aicc: maybe('AICc'),
    converged: f.boolean({
      label: 'Fit converged',
      help: 'Whether the parameter search settled within its step limit. The search is local, so a global optimum is not guaranteed.',
    }),
    forecast: f.table({
      label: 'Forecast',
      columns: {
        period: f.integer({ label: 'Period' }),
        date: f.optional(f.date({ label: 'Date' })),
        value: out('Forecast'),
        low: out('Lower'),
        high: out('Upper'),
      },
    }),
    comparison: f.table({
      label: 'Models compared',
      columns: {
        model: f.choice({ label: 'Model', options: MODELS }),
        aicc: out('AICc'),
        rmse: out('RMSE'),
      },
    }),
    chart: f.hidden(
      f.table({
        label: 'History and forecast',
        max: MAX_N + MAX_H,
        columns: {
          at: f.text({ label: 'Period' }),
          forecast: maybe('Forecast'),
          actual: maybe('Actual'),
          fitted: maybe('Fitted'),
          low: maybe('Lower'),
          high: maybe('Upper'),
        },
      }),
    ),
  },
  chart: {
    type: 'band',
    table: 'chart',
    x: 'at',
    y: ['forecast', 'actual', 'fitted'],
    bands: [['low', 'high']],
    scale: 'fit',
  },
  compute: (inp) => {
    const { series, horizon, season, model, level, start, spacing } = inp;
    const n = series.length;
    const m = season > 1 ? season : 0;
    if (start) {
      const yr = parseDate(start).year;
      check(
        yr >= 1000 && yr <= 9000,
        'Choose a start date between the years 1000 and 9000.',
        'start',
      );
    }
    const mid = mean(series);
    let spread = 0;
    for (const v of series) spread += (v - mid) ** 2;
    const sd = Math.sqrt(spread / n);
    const flat = sd <= 1e-12 * Math.max(1, Math.abs(mid)) || sd < 1e-100;
    // Fit on centered, scaled values so the search behaves the same at any scale.
    const unit = flat ? 1 : sd;
    const y = Float64Array.from(series, (v) => (flat ? 0 : (v - mid) / unit));

    const shapeOf = (k: Model): Shape => ({ trend: SHAPES[k][0], m: SHAPES[k][1] ? m : 0 });
    const need = (k: Model) => Math.max(paramCount(shapeOf(k)) + 3, SHAPES[k][1] ? 2 * m : 0);

    let tries: Model[];
    if (model === 'auto') {
      tries = ALL.filter((k) => (m || !SHAPES[k][1]) && n >= need(k));
      if (m && !tries.some((k) => SHAPES[k][1]))
        refuse(
          `A season of ${m} periods needs at least ${need('seasonal')} values. Add more, or set periods per season to 1.`,
          'season',
        );
    } else {
      check(
        m || !SHAPES[model][1],
        'Set how many periods make up one season, such as 12 for monthly data.',
        'season',
      );
      check(
        n >= need(model),
        `${MODELS[model]} needs at least ${need(model)} values here.`,
        'series',
      );
      tries = [model];
    }

    const fixed: Fixed = {};
    for (const k of ['alpha', 'beta', 'gamma', 'phi'] as const)
      if (inp[k] !== null) fixed[k] = inp[k]!;

    const pattern = m ? seasonalPattern(y, m) : null;
    const budget = Math.max(20, Math.min(140, Math.floor(WORK / n / tries.length)));
    const score = (fit: Fitted) => aiccOf(Math.max(fit.sse, n * 1e-16) * unit * unit, n, fit.count);
    let hint: Fitted | undefined;
    const fits = tries.map((k) => {
      const shape = shapeOf(k);
      let found = search(
        y,
        shape,
        pattern,
        fixed,
        budget,
        undefined,
        shape.trend === 'damped' ? hint : undefined,
      );
      let fit = finish(y, found);
      if (shape.m && found.x.length) {
        // Search again around the seasonal pattern just estimated.
        found = search(y, shape, fit.start.season, fixed, Math.floor(budget / 2), found.x);
        const again = finish(y, found);
        if (again.sse <= fit.sse) fit = again;
      }
      hint = fit;
      return { k, fit, found, aicc: score(fit) };
    });
    fits.sort((a, b) => (a.aicc ?? Infinity) - (b.aicc ?? Infinity));
    const lead = fits[0];
    if (lead.fit.m && lead.found.x.length) {
      // Polish the chosen seasonal model with every initial state refitted at each step.
      const steps = Math.max(6, Math.min(40, Math.floor((WORK * 1.5) / (n * (4 * m + 12)))));
      const polished = finish(y, lead.found, steps);
      if (polished.sse <= lead.fit.sse) {
        lead.fit = polished;
        lead.aicc = score(polished);
      }
    }
    const { k, fit, aicc } = fits[0];

    const back = (v: number) => mid + v * unit;
    const sse = flat || fit.sse < n * 1e-20 ? 0 : fit.sse;
    const sigma = Math.sqrt(sse / (n - fit.count)) * unit;
    const z = normIsf((1 - level / 100) / 2);
    const fc = forecast(fit, horizon);
    const rows = fc.mean.map((v, i) => {
      const value = back(v);
      const half = z * sigma * Math.sqrt(fc.scale[i]);
      return {
        period: n + i + 1,
        date: start ? dateAt(start, spacing, n + i) : null,
        value,
        low: value - half,
        high: value + half,
      };
    });
    check(
      rows.every((r) => Number.isFinite(r.low) && Number.isFinite(r.high)),
      'These smoothing parameters make the forecast unstable.',
      'alpha',
    );

    const at = (i: number) => (start ? labelAt(dateAt(start, spacing, i), spacing) : String(i + 1));
    const chart = series.map((v, i) => {
      const last = i === n - 1 ? v : null;
      return {
        at: at(i),
        forecast: last,
        actual: v as number | null,
        fitted: back(fit.fitted[i]) as number | null,
        low: last,
        high: last,
      };
    });
    rows.forEach((r, i) => {
      chart.push({
        at: at(n + i),
        forecast: r.value,
        actual: null,
        fitted: null,
        low: r.low,
        high: r.high,
      });
    });
    const rmseOf = (g: Fitted) => Math.sqrt(g.sse / n) * unit;
    let abs = 0;
    for (let i = 0; i < n; i++) abs += Math.abs(y[i] - fit.fitted[i]);

    return {
      next: rows[0].value,
      nextLow: rows[0].low,
      nextHigh: rows[0].high,
      chosen: k,
      total: rows.reduce((t, r) => t + r.value, 0),
      fittedAlpha: fit.alpha,
      fittedBeta: fit.trend === 'none' ? null : fit.beta,
      fittedGamma: fit.m ? fit.gamma : null,
      fittedPhi: fit.trend === 'damped' ? fit.phi : null,
      rmse: Math.sqrt(sse / n) * unit,
      mae: sse ? (abs / n) * unit : 0,
      aicc,
      converged: fit.converged,
      forecast: rows,
      comparison:
        model === 'auto'
          ? fits.map((c) => ({ model: c.k, aicc: c.aicc!, rmse: rmseOf(c.fit) }))
          : [],
      chart,
    };
  },
  checks: {
    'Forecasts lie inside their intervals': (o) =>
      o.forecast.every((r) => r.low <= r.value && r.value <= r.high),
    'One row per forecast period': (o, i) =>
      o.forecast.length === i.horizon && o.chart.length === i.series.length + i.horizon,
    'Intervals never narrow further out': (o) =>
      o.forecast.every(
        (r, i) =>
          !i ||
          r.high - r.low >=
            (o.forecast[i - 1].high - o.forecast[i - 1].low) * (1 - 1e-9) -
              1e-9 * Math.abs(r.value),
      ),
  },
  probes: [
    { series: long, season: 12, horizon: MAX_H },
    { series: long, season: 24, horizon: MAX_H },
    { series: long.slice(0, 100), season: 12 },
    { series: long, season: 12, model: 'holtWintersDamped' },
    { series: [5, 5, 5, 5, 5, 5, 5, 5], season: 1 },
  ],
  // Expected values come from statsmodels ETSModel.
  examples: [
    {
      title: 'Three years of monthly sales',
      inputs: { series: monthly, season: 12, horizon: 12 },
      outputs: { chosen: 'holtWinters' },
    },
    {
      title: 'Steady weekly orders',
      inputs: { series: steady, horizon: 4 },
      outputs: { chosen: 'simple', fittedAlpha: 0.5406 },
      tolerance: 0.005,
    },
    {
      title: 'Growing user base',
      inputs: { series: rising, horizon: 6 },
      outputs: { chosen: 'holt' },
    },
    {
      title: 'Growth that is levelling off',
      inputs: { series: slowing, horizon: 6 },
      outputs: { chosen: 'damped', fittedPhi: 0.886 },
      tolerance: 0.01,
    },
    {
      title: 'Weekly orders, fixed smoothing',
      inputs: { series: steady, model: 'simple', horizon: 3, alpha: 0.3 },
      outputs: {
        next: 138.01554,
        rmse: 7.4618194,
        mae: 6.8904978,
        aicc: 179.94366,
        total: 414.04661,
        forecast: [
          { value: 138.01554, low: 122.74033, high: 153.29074 },
          { value: 138.01554, low: 122.06775, high: 153.96332 },
          { value: 138.01554, low: 121.42241, high: 154.60866 },
        ],
      },
      tolerance: 2e-4,
    },
    {
      title: 'Growing user base, fixed smoothing',
      inputs: { series: rising, model: 'holt', horizon: 4, level: 80, alpha: 0.5, beta: 0.1 },
      outputs: {
        next: 235.76918,
        rmse: 4.5203289,
        mae: 3.4539825,
        aicc: 162.01869,
        total: 980.25262,
        forecast: [
          { value: 235.76918, low: 229.42323, high: 242.11513 },
          { value: 241.96516, low: 234.56457, high: 249.36575 },
          { value: 248.16115, low: 239.52972, high: 256.79257 },
          { value: 254.35713, low: 244.34339, high: 264.37087 },
        ],
      },
      tolerance: 2e-4,
    },
    {
      title: 'Slowing growth, fixed damping',
      inputs: { series: slowing, model: 'damped', horizon: 4, alpha: 0.4, beta: 0.15, phi: 0.9 },
      outputs: {
        next: 211.32784,
        rmse: 3.4072454,
        mae: 2.9009124,
        aicc: 191.24235,
        total: 850.08231,
        forecast: [
          { value: 211.32784, low: 204.01237, high: 218.64331 },
          { value: 212.17828, low: 203.88167, high: 220.47489 },
          { value: 212.94367, low: 203.35729, high: 222.53005 },
          { value: 213.63253, low: 202.52904, high: 224.73601 },
        ],
      },
      tolerance: 2e-4,
    },
    {
      title: 'Daily visits with a weekly cycle',
      inputs: {
        series: weekly,
        model: 'seasonal',
        horizon: 8,
        season: 7,
        alpha: 0.3,
        gamma: 0.2,
        start: '2027-03-01',
        spacing: 'day',
      },
      outputs: {
        next: 83.281271,
        rmse: 2.9662134,
        mae: 2.3831399,
        aicc: 151.60099,
        total: 805.65705,
        forecast: [
          { date: '2027-03-22', value: 83.281271, low: 75.590506, high: 90.972035 },
          { value: 89.144076, low: 81.114682, high: 97.17347 },
          { value: 93.659453, low: 85.305144, high: 102.01376 },
          { value: 96.442482, low: 87.775431, high: 105.10953 },
          { value: 105.33179, low: 96.36289, high: 114.30068 },
          { value: 132.65753, low: 123.39662, high: 141.91843 },
          { value: 121.85919, low: 112.3152, high: 131.40317 },
          { value: 83.281271, low: 72.991729, high: 93.570813 },
        ],
      },
      tolerance: 2e-4,
    },
    {
      title: 'Quarterly revenue, fixed smoothing',
      inputs: {
        series: quarterly,
        model: 'holtWinters',
        horizon: 6,
        season: 4,
        alpha: 0.4,
        beta: 0.1,
        gamma: 0.2,
      },
      outputs: {
        next: 344.46274,
        rmse: 6.1701548,
        mae: 5.1314854,
        aicc: 194.47718,
        total: 2302.6473,
        forecast: [
          { value: 344.46274, low: 329.65156, high: 359.27393 },
          { value: 383.92236, low: 367.36295, high: 400.48177 },
          { value: 433.97607, low: 415.18279, high: 452.76936 },
          { value: 365.94296, low: 344.47952, high: 387.4064 },
          { value: 367.44176, low: 341.36398, high: 393.51954 },
          { value: 406.90138, low: 377.61416, high: 436.1886 },
        ],
      },
      tolerance: 2e-4,
    },
    {
      title: 'Quarterly revenue with damping',
      inputs: {
        series: quarterly,
        model: 'holtWintersDamped',
        horizon: 6,
        season: 4,
        alpha: 0.4,
        beta: 0.1,
        gamma: 0.2,
        phi: 0.9,
      },
      outputs: {
        next: 339.68083,
        rmse: 7.1187821,
        mae: 5.9886634,
        aicc: 207.40773,
        total: 2231.9935,
        forecast: [
          { value: 339.68083, low: 322.03208, high: 357.32957 },
          { value: 376.85881, low: 357.20521, high: 396.51241 },
          { value: 424.27515, low: 402.18854, high: 446.36177 },
          { value: 353.29479, low: 328.45612, high: 378.13346 },
          { value: 350.91467, low: 321.34074, high: 380.4886 },
          { value: 386.96927, low: 354.43311, high: 419.50543 },
        ],
      },
      tolerance: 2e-4,
    },
  ],
  refusals: [
    { inputs: { series: rising, model: 'holtWinters' }, message: 'how many periods' },
    { inputs: { series: rising.slice(0, 12), season: 12 }, message: 'at least 24 values' },
    { inputs: { series: rising.slice(0, 6), model: 'damped' }, message: 'at least 8 values' },
  ],
});

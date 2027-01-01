import { check, defineFormula, f, formatNumber, plural, refuse } from 'formulast';
import { parseCsv, readCell } from 'formulast/lib/csv';
import { fSf, tIsf, tSf } from 'formulast/lib/stats';
import {
  type Column,
  clip,
  completeRows,
  confidenceField,
  findColumn,
  maybe,
  moments,
  noiseGrid,
  noStray,
  out,
  readColumns,
  readValue,
  sheet,
} from '../_shared/w3-stats-data';
import { gramInverse, leastSquares, quadForm, robustCovariance } from './ols';

const ROWS = 500;
const TERMS = 12;
const LEVELS = 8;

const homes = sheet(`
Price,Area,Rooms,Age,Garage
297,80,3,35,Yes
629,190,5,36,Yes
502,145,5,9,No
267,80,2,31,No
553,175,5,58,Yes
356,130,2,58,No
502,170,3,58,Yes
294,70,2,8,Yes
531,155,5,34,Yes
290,90,3,54,Yes
472,160,3,53,Yes
486,125,4,1,Yes
568,180,3,2,Yes
291,85,2,19,No
238,80,2,55,No
294,65,1,4,Yes
191,65,2,56,Yes
297,90,3,43,Yes
539,190,4,56,Yes
286,65,1,26,Yes
`);

const longley = sheet(`
Employed,Deflator,GNP,Unemployed,Armed,Population,Year
60323,83,234289,2356,1590,107608,1947
61122,88.5,259426,2325,1456,108632,1948
60171,88.2,258054,3682,1616,109773,1949
61187,89.5,284599,3351,1650,110929,1950
63221,96.2,328975,2099,3099,112075,1951
63639,98.1,346999,1932,3594,113270,1952
64989,99,365385,1870,3547,115094,1953
63761,100,363112,3578,3350,116219,1954
66019,101.2,397469,2904,3048,117388,1955
67857,104.6,419180,2822,2857,118734,1956
68169,108.4,442769,2936,2798,120445,1957
66513,110.8,444546,4681,2637,121950,1958
68655,112.6,482704,3813,2552,123366,1959
69564,114.2,502601,3931,2514,125368,1960
69331,115.7,518173,4806,2572,127852,1961
70551,116.9,554894,4007,2827,130081,1962
`);

const shops = sheet(`
Sales,Region,Staff,Hours
42,East,4,8
55,West,6,9
38,North,3,10
61,East,7,10
47,West,5,8
50,North,6,9
66,West,8,11
44,North,5,8
58,East,6,11
52,West,5,10
57,North,8,10
49,East,5,9
`);

const levelsOf = (c: Column, rows?: number[]) => {
  const vals = rows ? rows.map((i) => c.text[i]) : c.text;
  return [...new Set(vals.filter((v): v is string => v !== null))].sort();
};

const num = (x: number) => formatNumber(Number(x.toPrecision(5)));
const finite = (x: number) => (Number.isFinite(x) ? x : null);

interface Term {
  name: string;
  xs: number[];
}

export default defineFormula({
  title: 'Multiple regression',
  summary: 'Fits one outcome to several predictors and reports the effect of each.',
  about:
    'Ordinary least squares estimates how the outcome changes with each predictor while the others stay fixed. A text predictor with up to 8 categories becomes 0/1 indicators compared with its first category in sorted order; text columns with more categories, such as names, are left out. Rows with a blank or NA in a used column are dropped. The fit uses a QR decomposition and stops when one predictor is an exact combination of others. A VIF above 10 warns of heavy overlap. P-values and intervals use the t distribution and assume independent errors and a linear relationship. Robust (HC3) errors allow uneven spread. The prediction interval covers one new observation. Effects describe association and don’t prove cause.',
  tags: [
    'multivariate regression',
    'ols',
    'least squares',
    'regression coefficients',
    'adjusted r squared',
    'vif',
    'linear model',
    'robust standard errors',
    'which factors affect my outcome',
    'how much does each factor matter',
  ],
  equation:
    'y = b₀ + b₁x₁ + … + bₖxₖ + e\nb = R⁻¹Q′y, where X = QR\nR² = 1 − SSE ÷ SST\nadjusted R² = 1 − (1 − R²)(n − 1) ÷ (n − k − 1)\nF = ((SST − SSE) ÷ k) ÷ (SSE ÷ (n − k − 1))\nVIFⱼ = 1 ÷ (1 − Rⱼ²)',
  sources: [
    {
      title:
        'NIST/SEMATECH e-Handbook of Statistical Methods, 4.1.4.1 Linear Least Squares Regression',
      url: 'https://www.itl.nist.gov/div898/handbook/pmd/section1/pmd141.htm',
    },
    {
      title: 'NIST Statistical Reference Datasets: Longley',
      url: 'https://www.itl.nist.gov/div898/strd/lls/data/Longley.shtml',
    },
    {
      title:
        'J. G. MacKinnon and H. White, Some heteroskedasticity-consistent covariance estimators (1985)',
      url: 'https://doi.org/10.1016/0304-4076(85)90158-7',
    },
  ],
  inputs: {
    data: f.grid({
      label: 'Data',
      help: 'One variable per column and one observation per row. Text columns with a few categories work as predictors.',
      min: 3,
      max: ROWS,
      minColumns: 2,
      maxColumns: 16,
    }),
    outcome: f.optional(
      f.text({
        label: 'Outcome column',
        help: 'The column to explain. Blank uses the first column of numbers.',
        maxLength: 80,
      }),
    ),
    predictors: f.list({
      label: 'Predictor columns',
      help: 'Names of the columns to use. Leave empty to use all the others.',
      of: f.text({ label: 'Column', maxLength: 80 }),
      max: 15,
      default: [],
      advanced: true,
    }),
    errors: f.choice({
      label: 'Standard errors',
      default: 'classic',
      advanced: true,
      options: { classic: 'Classical', hc3: 'Robust (HC3)' },
    }),
    predictFor: f.optional(
      f.text({
        label: 'Predict for new values',
        help: 'One value per predictor, in column order, separated by commas.',
        maxLength: 1000,
        advanced: true,
      }),
    ),
    level: confidenceField(),
  },
  outputs: {
    rSquared: f.number({ label: 'R²', decimals: 4 }),
    adjustedRSquared: f.number({ label: 'Adjusted R²', decimals: 4 }),
    model: f.text({ label: 'Fitted equation' }),
    residualError: out('Residual standard error'),
    fStatistic: maybe(
      'F statistic',
      'Tests whether any predictor matters. Uses the chosen standard errors.',
    ),
    fPValue: maybe('p-value of the F test'),
    observations: f.integer({ label: 'Rows used' }),
    dfResidual: f.integer({ label: 'Residual degrees of freedom' }),
    predicted: maybe('Predicted outcome'),
    predictedLow: maybe('Prediction interval, lower'),
    predictedHigh: maybe('Prediction interval, upper'),
    notes: f.optional(f.text({ label: 'Notes' })),
    coefficients: f.table({
      label: 'Coefficients',
      columns: {
        term: f.text({ label: 'Term' }),
        estimate: out('Estimate'),
        stdError: out('Std. error'),
        t: maybe('t'),
        p: maybe('p-value'),
        low: out('Lower'),
        high: out('Upper'),
        standardized: f.optional(
          f.number({
            label: 'Std. beta',
            decimals: 3,
            help: 'Change in the outcome, in standard deviations, per standard deviation of the predictor.',
          }),
        ),
        vif: f.optional(f.number({ label: 'VIF', decimals: 2 })),
      },
    }),
    fitted: f.table({
      label: 'Fitted values',
      max: ROWS,
      columns: {
        row: f.integer({ label: 'Row' }),
        observed: out('Observed'),
        fit: out('Fitted'),
        residual: out('Residual'),
        leverage: f.number({ label: 'Leverage', decimals: 3 }),
        cooks: f.optional(f.number({ label: 'Cook’s distance', decimals: 3 })),
      },
    }),
  },
  chart: [
    {
      type: 'scatter',
      table: 'fitted',
      title: 'Observed against fitted',
      x: 'fit',
      y: ['observed'],
      trend: 'fit',
    },
    {
      type: 'scatter',
      table: 'fitted',
      title: 'Residuals against fitted',
      x: 'fit',
      y: ['residual'],
      lines: [{ y: 0 }],
    },
  ],
  compute: ({ data, outcome, predictFor, predictors, errors, level }) => {
    const cols = readColumns(data, 'data');
    const notes: string[] = [];
    const yi = outcome?.trim()
      ? findColumn(cols, outcome, 'outcome')
      : cols.findIndex((c) => c.kind === 'number' || c.stray >= 0);
    check(yi >= 0, 'Enter at least one column of numbers as the outcome.', 'data');
    const target = cols[yi];
    noStray(target, 'data');
    check(
      target.kind === 'number',
      `The outcome “${clip(target.name)}” must hold numbers.`,
      'outcome',
    );

    const named = predictors.filter((s) => s.trim());
    const chosen: Column[] = [];
    const left: string[] = [];
    if (named.length) {
      for (const s of named) {
        const i = findColumn(cols, s, 'predictors');
        const c = cols[i];
        check(
          i !== yi,
          `“${clip(c.name)}” is the outcome, so it can’t also be a predictor.`,
          'predictors',
        );
        check(!chosen.includes(c), `“${clip(c.name)}” is listed twice.`, 'predictors');
        noStray(c, 'data');
        check(c.kind !== 'empty', `“${clip(c.name)}” is empty.`, 'predictors');
        if (c.kind === 'text')
          check(
            levelsOf(c).length <= LEVELS,
            `“${clip(c.name)}” has more than ${LEVELS} categories.`,
            'predictors',
          );
        chosen.push(c);
      }
    } else
      cols.forEach((c, i) => {
        if (i === yi) return;
        noStray(c, 'data');
        if (c.kind === 'empty' || (c.kind === 'text' && levelsOf(c).length > LEVELS))
          left.push(clip(c.name));
        else chosen.push(c);
      });
    check(chosen.length, 'Add at least one predictor column beside the outcome.', 'data');
    if (left.length)
      notes.push(`Left out ${clip(left.join(', '), 200)} (empty or too many categories).`);

    const rows = completeRows([target, ...chosen], data.rows.length);
    const n = rows.length;
    const dropped = data.rows.length - n;
    if (dropped) notes.push(`Dropped ${plural(dropped, 'row')} with missing values.`);

    const terms: Term[] = [];
    const levels = chosen.map((c) => {
      if (c.kind === 'number') {
        terms.push({ name: c.name, xs: rows.map((i) => c.numbers[i]!) });
        return [];
      }
      const lv = levelsOf(c, rows);
      check(
        lv.length !== 1,
        `“${clip(c.name)}” has the same value in every row used. Remove it.`,
        'data',
      );
      for (const l of lv.slice(1))
        terms.push({
          name: `${c.name}: ${clip(l, 60)}`,
          xs: rows.map((i) => (c.text[i] === l ? 1 : 0)),
        });
      if (lv.length) notes.push(`${clip(c.name)} is compared with “${clip(lv[0])}”.`);
      return lv;
    });
    const k = terms.length;
    check(
      k <= TERMS,
      `That makes ${k} predictors once categories are counted. Use at most ${TERMS}.`,
      'data',
    );
    check(
      n >= k + 2,
      `Fitting ${plural(k, 'predictor')} needs at least ${k + 2} complete rows, and there ${n === 1 ? 'is' : 'are'} ${n}.`,
      'data',
    );

    const ys = rows.map((i) => target.numbers[i]!);
    const my = moments(ys);
    check(
      my.ss > 0,
      `The outcome “${clip(target.name)}” has the same value in every row used.`,
      'data',
    );
    const mx = terms.map((t) => {
      const m = moments(t.xs);
      check(m.ss > 0, `“${clip(t.name)}” has the same value in every row used. Remove it.`, 'data');
      return m;
    });
    const len = mx.map((m) => Math.sqrt(m.ss));
    const scaled = mx.map((m, j) => Float64Array.from(m.dev, (d) => d / len[j]));
    const fit = leastSquares(scaled, my.dev);
    if (typeof fit === 'number') {
      let twin = -1;
      for (let j = 0; j < fit && twin < 0; j++) {
        let r = 0;
        for (let i = 0; i < n; i++) r += scaled[j][i] * scaled[fit][i];
        if (Math.abs(r) > 1 - 1e-12) twin = j;
      }
      refuse(
        twin >= 0
          ? `“${clip(terms[fit].name)}” is collinear with “${clip(terms[twin].name)}”: one is a fixed multiple of the other. Remove one of them.`
          : `“${clip(terms[fit].name)}” is collinear: it can be computed exactly from the predictors before it. Remove it or one of those.`,
        'data',
      );
    }

    const df = n - k - 1;
    // Residuals at the level of rounding in y mean an exact fit.
    const dust = n * (Math.max(Math.abs(my.mean), Math.sqrt(my.ss / n)) * 1e-13) ** 2;
    const exact = fit.sse <= dust || fit.sse <= my.ss * 1e-24;
    const sse = exact ? 0 : fit.sse;
    const s2 = sse / df;
    const r2 = Math.max(0, 1 - sse / my.ss);
    const inv = gramInverse(fit.rinv);
    const shift = mx.map((m, j) => m.mean / len[j]);
    const b0 = my.mean - fit.beta.reduce((t, b, j) => t + b * shift[j], 0);
    const est = [b0, ...fit.beta.map((b, j) => b / len[j])];
    const unit = [1, ...len];

    // Covariance in scaled units, intercept first.
    let cov: number[][];
    if (errors === 'hc3' && !exact) {
      check(
        fit.leverage.every((h) => h < 1 - 1e-8),
        'One row alone determines a coefficient, so robust errors are undefined. Use classical errors.',
        'errors',
      );
      cov = robustCovariance(fit, shift);
    } else {
      const cross = inv.map((r) => r.reduce((t, v, j) => t + v * shift[j], 0));
      const v0 = 1 / n + cross.reduce((t, v, j) => t + v * shift[j], 0);
      cov = [[v0, ...cross.map((v) => -v)], ...inv.map((r, i) => [-cross[i], ...r])].map((r) =>
        r.map((v) => v * s2),
      );
    }
    const crit = tIsf((1 - level / 100) / 2, df);
    const vif = inv.map((r, j) => Math.max(1, r[j]));
    const coefficients = est.map((b, j) => {
      const se = Math.sqrt(Math.max(0, cov[j][j])) / unit[j];
      const t = se > 0 ? finite(b / se) : null;
      return {
        term: j ? terms[j - 1].name : 'Intercept',
        estimate: b,
        stdError: se,
        t,
        p: t === null ? null : Math.min(1, 2 * tSf(Math.abs(t), df)),
        low: b - crit * se,
        high: b + crit * se,
        standardized: j ? fit.beta[j - 1] / Math.sqrt(my.ss) : null,
        vif: j ? vif[j - 1] : null,
      };
    });

    let F: number | null = null;
    if (!exact) {
      if (errors === 'hc3') {
        const w = quadForm(
          cov.slice(1).map((r) => r.slice(1)),
          fit.beta,
        );
        F = w === null ? null : finite(w / k);
      } else F = finite(Math.max(0, my.ss - sse) / k / s2);
    } else notes.push('The fit is exact, so tests are undefined.');

    const tangled = terms.filter((_, j) => vif[j] > 10).map((t) => clip(t.name));
    if (tangled.length)
      notes.push(`Heavy overlap (VIF above 10): ${clip(tangled.join(', '), 200)}.`);
    if (n < 10 * k && !exact)
      notes.push('Fewer than 10 rows per predictor, so estimates may be unstable.');

    const fitted = rows.map((r, i) => {
      const e = exact ? 0 : fit.resid[i];
      const h = Math.min(1, fit.leverage[i]);
      return {
        row: r + 1,
        observed: ys[i],
        fit: ys[i] - e,
        residual: e,
        leverage: h,
        cooks:
          exact || h > 1 - 1e-10 ? null : finite(((e * e) / ((k + 1) * s2)) * (h / (1 - h) ** 2)),
      };
    });

    let predicted: number | null = null;
    let half = 0;
    if (predictFor?.trim()) {
      const given = (parseCsv(predictFor, ',', 'predictFor')[0] ?? []).map((s) => s.trim());
      check(
        given.length === chosen.length,
        `Give ${plural(chosen.length, 'value')} in this order: ${clip(chosen.map((c) => c.name).join(', '), 200)}.`,
        'predictFor',
      );
      const x0: number[] = [];
      let beyond = false;
      chosen.forEach((c, i) => {
        const v = readValue(readCell(given[i]), 0, c.name, 'predictFor');
        if (c.kind === 'number') {
          check(typeof v === 'number', `Give a number for “${clip(c.name)}”.`, 'predictFor');
          const xs = terms[x0.length].xs;
          if (v < Math.min(...xs) || v > Math.max(...xs)) beyond = true;
          x0.push(v);
        } else {
          const lv = levels[i];
          const hit =
            lv.find((l) => l === given[i]) ??
            lv.find((l) => l.toLowerCase() === given[i].toLowerCase());
          check(
            hit !== undefined,
            `“${clip(c.name)}” takes one of: ${clip(lv.join(', '), 200)}.`,
            'predictFor',
          );
          for (const l of lv.slice(1)) x0.push(l === hit ? 1 : 0);
        }
      });
      const z = x0.map((x, j) => (x - mx[j].mean) / len[j]);
      predicted = my.mean + z.reduce((t, v, j) => t + v * fit.beta[j], 0);
      // Leverage of the new point: z' (X'X)⁻¹ z.
      const h0 =
        1 / n + z.reduce((t, v, i) => t + v * inv[i].reduce((s, w, j) => s + w * z[j], 0), 0);
      half = crit * Math.sqrt(s2 * (1 + h0));
      check(
        Number.isFinite(predicted) && Number.isFinite(half),
        'Those values are too far outside the data to predict.',
        'predictFor',
      );
      if (beyond) notes.push('The prediction lies outside the range of the data.');
    }

    const model =
      `${clip(target.name)} = ${num(b0)}` +
      terms
        .map(
          (t, j) => ` ${est[j + 1] < 0 ? '−' : '+'} ${num(Math.abs(est[j + 1]))} × ${clip(t.name)}`,
        )
        .join('');

    return {
      rSquared: r2,
      adjustedRSquared: 1 - ((1 - r2) * (n - 1)) / df,
      model,
      residualError: Math.sqrt(s2),
      fStatistic: F,
      fPValue: F === null ? null : fSf(F, k, df),
      observations: n,
      dfResidual: df,
      predicted,
      predictedLow: predicted === null ? null : predicted - half,
      predictedHigh: predicted === null ? null : predicted + half,
      notes: notes.length ? clip(notes.join(' '), 1500) : null,
      coefficients,
      fitted,
    };
  },
  checks: {
    'Residuals sum to zero': (o) => {
      let s = 0;
      let size = 0;
      for (const r of o.fitted) {
        s += r.residual;
        size += Math.abs(r.observed) + Math.abs(r.residual);
      }
      return Math.abs(s) <= 1e-8 * size + 1e-300;
    },
    'Leverages sum to the number of coefficients': (o) =>
      Math.abs(o.fitted.reduce((t, r) => t + r.leverage, 0) - o.coefficients.length) < 1e-6,
  },
  probes: [{ data: noiseGrid(ROWS, TERMS + 1), errors: 'hc3' }],
  examples: [
    {
      title: 'Home prices in thousands',
      inputs: { data: homes },
      outputs: {
        rSquared: 0.9835422464,
        adjustedRSquared: 0.9791535122,
        residualError: 19.41280061,
        fStatistic: 224.1061278,
        fPValue: 3.514351696e-13,
        observations: 20,
        dfResidual: 15,
        coefficients: [
          {
            term: 'Intercept',
            estimate: 82.91899037,
            stdError: 14.62056645,
            t: 5.671393833,
            p: 4.436793603e-5,
            low: 51.75599066,
            high: 114.0819901,
            standardized: null,
            vif: null,
          },
          {
            term: 'Area',
            estimate: 2.479546607,
            stdError: 0.1481762127,
            t: 16.73376962,
            p: 4.106223894e-11,
            low: 2.163716486,
            high: 2.795376729,
            standardized: 0.865973949,
            vif: 2.440859534,
          },
          {
            term: 'Rooms',
            estimate: 15.68968169,
            stdError: 5.268873139,
            t: 2.977805932,
            p: 0.009387359689,
            low: 4.45934443,
            high: 26.92001895,
            standardized: 0.1514399912,
            vif: 2.357268617,
          },
          {
            term: 'Age',
            estimate: -1.476308428,
            stdError: 0.2142972609,
            t: -6.889068118,
            p: 5.155128976e-6,
            low: -1.933072227,
            high: -1.019544628,
            standardized: -0.2333743757,
            vif: 1.045938344,
          },
          {
            term: 'Garage: Yes',
            estimate: 25.64223771,
            stdError: 10.23952805,
            t: 2.504240195,
            p: 0.02430152642,
            low: 3.817200306,
            high: 47.46727511,
            standardized: 0.0847272303,
            vif: 1.043313338,
          },
        ],
      },
    },
    {
      title: 'Longley employment data',
      inputs: { data: longley },
      outputs: {
        rSquared: 0.9954790046,
        adjustedRSquared: 0.9924650076,
        residualError: 304.8540736,
        fStatistic: 330.2853392,
        fPValue: 4.984030529e-10,
        observations: 16,
        dfResidual: 9,
        coefficients: [
          {
            term: 'Intercept',
            estimate: -3482258.635,
            stdError: 890420.3836,
            t: -3.910802918,
            p: 0.003560403664,
            low: -5496529.483,
            high: -1467987.786,
            standardized: null,
            vif: null,
          },
          {
            term: 'Deflator',
            estimate: 15.06187227,
            stdError: 84.91492577,
            t: 0.1773760282,
            p: 0.8631408328,
            low: -177.0290353,
            high: 207.1527798,
            standardized: 0.04628202267,
            vif: 135.5324383,
          },
          {
            term: 'GNP',
            estimate: -0.03581917929,
            stdError: 0.03349100777,
            t: -1.069516317,
            p: 0.3126810611,
            low: -0.1115811024,
            high: 0.03994274383,
            standardized: -1.013746349,
            vif: 1788.513483,
          },
          {
            term: 'Unemployed',
            estimate: -2.020229804,
            stdError: 0.4883996817,
            t: -4.136427356,
            p: 0.002535091734,
            low: -3.125066642,
            high: -0.9153929657,
            standardized: -0.5375425776,
            vif: 33.6188906,
          },
          {
            term: 'Armed',
            estimate: -1.033226867,
            stdError: 0.2142741632,
            t: -4.82198531,
            p: 0.0009443667642,
            low: -1.5179487,
            high: -0.5485050342,
            standardized: -0.2047406923,
            vif: 3.588930193,
          },
          {
            term: 'Population',
            estimate: -0.05110410565,
            stdError: 0.2260732001,
            t: -0.2260511447,
            p: 0.8262117958,
            low: -0.5625172145,
            high: 0.4603090032,
            standardized: -0.1012211139,
            vif: 399.1510223,
          },
          {
            term: 'Year',
            estimate: 1829.151465,
            stdError: 455.4784991,
            t: 4.015889813,
            p: 0.003036803342,
            low: 798.7875153,
            high: 2859.515414,
            standardized: 2.479664383,
            vif: 758.9805974,
          },
        ],
      },
    },
    {
      title: 'Regions, robust errors, and a prediction',
      inputs: { data: shops, errors: 'hc3', level: 90, predictFor: 'West, 6, 10' },
      outputs: {
        rSquared: 0.9821789269,
        adjustedRSquared: 0.9719954566,
        residualError: 1.375269958,
        fStatistic: 65.57488445,
        fPValue: 1.248420524e-5,
        observations: 12,
        dfResidual: 7,
        coefficients: [
          {
            term: 'Intercept',
            estimate: 10.68983957,
            stdError: 4.83359255,
            t: 2.211572337,
            p: 0.06265168022,
            low: 1.532218542,
            high: 19.8474606,
            standardized: null,
            vif: null,
          },
          {
            term: 'Region: North',
            estimate: -4.74973262,
            stdError: 1.575794556,
            t: -3.014182655,
            p: 0.01954626726,
            low: -7.735199273,
            high: -1.764265968,
            standardized: -0.2845663069,
            vif: 1.350445633,
          },
          {
            term: 'Region: West',
            estimate: 0.4272727273,
            stdError: 0.9978955392,
            t: 0.4281738023,
            p: 0.6813903729,
            low: -1.463318811,
            high: 2.317864266,
            standardized: 0.02559879298,
            vif: 1.36969697,
          },
          {
            term: 'Staff',
            estimate: 4.145454545,
            stdError: 0.5807075131,
            t: 7.138627368,
            p: 0.0001872127346,
            low: 3.045258515,
            high: 5.245650576,
            standardized: 0.7553658374,
            vif: 1.345454545,
          },
          {
            term: 'Hours',
            estimate: 2.001069519,
            stdError: 0.5062246693,
            t: 3.952927702,
            p: 0.005511315243,
            low: 1.041987091,
            high: 2.960151947,
            standardized: 0.2638562294,
            vif: 1.326203209,
          },
        ],
        predicted: 56.00053476,
        predictedLow: 53.05767551,
        predictedHigh: 58.94339401,
        fitted: [
          {
            row: 1,
            fit: 43.2802139,
            residual: -1.280213904,
            leverage: 0.4401069519,
            cooks: 0.2433140799,
          },
          {
            row: 2,
            fit: 53.99946524,
            residual: 1.000534759,
            leverage: 0.2756684492,
            cooks: 0.05561996394,
          },
          {
            row: 3,
            fit: 38.38716578,
            residual: -0.3871657754,
            leverage: 0.785026738,
            cooks: 0.2692548649,
          },
          {
            row: 4,
            fit: 59.71871658,
            residual: 1.281283422,
            leverage: 0.3438502674,
            cooks: 0.1386461939,
          },
          {
            row: 5,
            fit: 47.85294118,
            residual: -0.8529411765,
            leverage: 0.4264705882,
            cooks: 0.09974013274,
          },
          {
            row: 6,
            fit: 48.82245989,
            residual: 1.177540107,
            leverage: 0.279144385,
            cooks: 0.07876582477,
          },
          {
            row: 7,
            fit: 66.29251337,
            residual: -0.292513369,
            leverage: 0.4810160428,
            cooks: 0.0161583577,
          },
          {
            row: 8,
            fit: 42.67593583,
            residual: 1.324064171,
            leverage: 0.3786096257,
            cooks: 0.1817752537,
          },
          {
            row: 9,
            fit: 57.57433155,
            residual: 0.4256684492,
            leverage: 0.4401069519,
            cooks: 0.02689955431,
          },
          {
            row: 10,
            fit: 51.85508021,
            residual: 0.1449197861,
            leverage: 0.3665775401,
            cooks: 0.002029029624,
          },
          {
            row: 11,
            fit: 59.1144385,
            residual: -2.114438503,
            leverage: 0.5122994652,
            cooks: 1.01826693,
          },
          {
            row: 12,
            fit: 49.42673797,
            residual: -0.4267379679,
            leverage: 0.2711229947,
            cooks: 0.009827306639,
          },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { data: sheet('y,a,b\n1,1,2\n3,2,4\n2,3,6\n5,4,8\n4,5,10') },
      message: 'collinear',
    },
  ],
});

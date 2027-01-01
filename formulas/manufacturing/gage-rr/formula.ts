import { check, defineFormula, f } from 'formulast';
import { fSf } from '../_shared/dist';
import { pct } from '../_shared/fields';

const A =
  '20 20.07  20.1 20.01  19.97 19.95\n20.43 20.4  20.48 20.35  20.46 20.38\n19.73 19.69  19.72 19.76  19.72 19.67\n20.89 20.93  20.9 20.86  20.9 20.85\n19.4 19.46  19.52 19.48  19.41 19.48\n20.24 20.19  20.2 20.26  20.22 20.16\n20.63 20.65  20.63 20.6  20.6 20.59\n19.85 19.74  19.81 19.8  19.69 19.79';
const B =
  '5.01 5.09 5.07  5.02 4.97 4.99\n5.72 5.67 5.73  5.72 5.74 5.7\n6.14 6.12 6.09  6.19 6.21 6.23\n6.58 6.68 6.66  6.4 6.36 6.45\n7.04 7.11 7.14  7.13 7.18 7.14';

function parse(text: string): number[][] {
  const rows = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  check(
    rows.length >= 2 && rows.length <= 50,
    'Enter between 2 and 50 rows, one for each part.',
    'data',
  );
  return rows.map((l, i) =>
    l
      .split(/[\s,;]+/)
      .filter(Boolean)
      .map((t) => {
        const v = Number(t);
        check(
          /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) && Math.abs(v) <= 1e9,
          `Row ${i + 1} has “${t.slice(0, 20)}”, which isn’t a usable number. Leave out headings and labels.`,
          'data',
        );
        return v;
      }),
  );
}

export default defineFormula({
  title: 'Gage R&R',
  summary:
    'Splits measurement variation into repeatability, reproducibility, and part differences with ANOVA.',
  about:
    'A crossed gage study has several operators measure the same parts several times. A two-way random-effects ANOVA then separates gauge noise (repeatability) from differences between operators (reproducibility). The operator-by-part interaction is pooled into repeatability when its p-value is at or above the cutoff, and negative variance estimates are set to zero. By the usual AIAG guideline, under 10% of study variation is acceptable, 10% to 30% may be, and over 30% is not; five or more distinct categories are expected. Choose parts that span the real process range, or the percentage will look worse than it is.',
  tags: [
    'gage r&r',
    'gauge r&r',
    'grr',
    'msa',
    'measurement system analysis',
    'repeatability',
    'reproducibility',
    'number of distinct categories',
  ],
  equation:
    'repeatability = MS error\noperator = (MS operator − MS error or interaction) ÷ (parts × trials)\ninteraction = (MS interaction − MS error) ÷ trials\npart = (MS part − MS error or interaction) ÷ (operators × trials)\n% study variation = σ ÷ σ total\nndc = floor(1.41 × σ part ÷ σ gage)',
  sources: [
    {
      title: 'Minitab: Methods and formulas for the gage R&R table',
      url: 'https://support.minitab.com/en-us/minitab/help-and-how-to/quality-and-process-improvement/measurement-system-analysis/how-to/gage-study/crossed-gage-r-r-study/methods-and-formulas/gage-r-r-table/',
    },
    { title: 'AIAG, Measurement Systems Analysis reference manual, 4th ed., 2010' },
  ],
  inputs: {
    operators: f.integer({ label: 'Operators', min: 2, max: 6, default: 3 }),
    trials: f.integer({ label: 'Trials per operator', min: 2, max: 6, default: 2 }),
    data: f.text({
      label: 'Measurements',
      multiline: true,
      maxLength: 10000,
      help: 'One row per part. On each row put all trials of operator 1, then all trials of operator 2, and so on. Paste from a spreadsheet or separate with spaces or commas.',
    }),
    tolerance: f.optional(
      f.number({
        label: 'Tolerance width',
        min: 1e-9,
        max: 1e9,
        help: 'Optional. Upper limit minus lower limit.',
      }),
    ),
    alpha: f.number({
      label: 'Cutoff for dropping the interaction',
      min: 0,
      max: 1,
      default: 0.25,
      advanced: true,
      help: 'AIAG uses 0.25. Use 0 to always pool it or 1 to always keep it.',
    }),
    spreadK: f.choice({
      label: 'Study variation width',
      default: 'six',
      options: { six: '6σ', old: '5.15σ' },
      advanced: true,
    }),
  },
  outputs: {
    study: pct('Gage R&R, share of study variation'),
    verdict: f.text({ label: 'Assessment' }),
    ndc: f.integer({ label: 'Distinct categories' }),
    ofTol: f.optional(pct('Gage R&R, share of tolerance')),
    contribution: pct('Gage R&R, share of variance'),
    repeat: pct('Repeatability'),
    reprod: pct('Reproducibility'),
    pValue: f.number({ label: 'Interaction p-value', decimals: 3 }),
    model: f.text({ label: 'Model' }),
    components: f.table({
      label: 'Variance components',
      columns: {
        source: f.text({ label: 'Source' }),
        variance: f.number({ label: 'Variance' }),
        share: pct('% Contribution'),
        sd: f.number({ label: 'Std dev' }),
        sv: f.number({ label: 'Study var' }),
        svShare: pct('% Study var'),
        tolShare: f.optional(pct('% Tolerance')),
      },
    }),
  },
  compute: ({ operators: b, trials: n, data, tolerance, alpha, spreadK }) => {
    const rows = parse(data);
    const a = rows.length;
    rows.forEach((r, i) => {
      check(
        r.length === b * n,
        `Row ${i + 1} has ${r.length} values, but ${b} operators × ${n} trials needs ${b * n}.`,
        'data',
      );
    });
    const base = rows[0][0];
    const cell = rows.map((r) =>
      Array.from(
        { length: b },
        (_, j) => r.slice(j * n, j * n + n).reduce((s, v) => s + v - base, 0) / n,
      ),
    );
    const pm = cell.map((c) => c.reduce((s, v) => s + v, 0) / b);
    const om = Array.from({ length: b }, (_, j) => cell.reduce((s, c) => s + c[j], 0) / a);
    const g = pm.reduce((s, v) => s + v, 0) / a;
    const ssp = b * n * pm.reduce((s, v) => s + (v - g) ** 2, 0);
    const sso = a * n * om.reduce((s, v) => s + (v - g) ** 2, 0);
    let ssi = 0,
      sse = 0;
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        ssi += n * (cell[i][j] - pm[i] - om[j] + g) ** 2;
        for (let t = 0; t < n; t++) sse += (rows[i][j * n + t] - base - cell[i][j]) ** 2;
      }
    const total = ssp + sso + ssi + sse;
    check(total > 0, 'All the measurements are identical.', 'data');
    const tiny = total * 1e-12;
    const di = (a - 1) * (b - 1),
      de = a * b * (n - 1);
    const msp = ssp / (a - 1),
      mso = sso / (b - 1),
      msi = ssi / di,
      mse = sse / de;
    const pValue = ssi <= tiny ? 1 : sse <= tiny ? 0 : fSf(msi / mse, di, de);
    const keep = alpha >= 1 || pValue < alpha;
    const rep = keep ? mse : (ssi + sse) / (di + de);
    const ref = keep ? msi : rep;
    const inter = keep ? Math.max(0, (msi - mse) / n) : 0;
    const op = Math.max(0, (mso - ref) / (a * n));
    const part = Math.max(0, (msp - ref) / (b * n));
    const grr = rep + op + inter;
    check(
      grr > tiny / (a * b * n),
      'Repeated measurements agree exactly, so there is no gauge variation to analyze.',
      'data',
    );
    const all = grr + part;
    const k = spreadK === 'six' ? 6 : 5.15;
    const sv = (v: number) => 100 * Math.sqrt(v / all);
    const tol = (v: number) => (tolerance === null ? null : (100 * k * Math.sqrt(v)) / tolerance);
    const list: [string, number][] = [
      ['Total gage R&R', grr],
      ['Repeatability', rep],
      ['Reproducibility', op + inter],
    ];
    if (keep) list.push(['Operator', op], ['Operator × part', inter]);
    list.push(['Part to part', part], ['Total variation', all]);
    const judge = tol(grr) ?? sv(grr);
    const basis = tolerance === null ? 'of study variation' : 'of tolerance';
    return {
      study: sv(grr),
      verdict: `${judge < 10 ? 'Acceptable' : judge <= 30 ? 'Marginal' : 'Unacceptable'} (${judge.toFixed(1)}% ${basis})`,
      ndc: Math.max(1, Math.floor(1.41 * Math.sqrt(part / grr))),
      ofTol: tol(grr),
      contribution: (100 * grr) / all,
      repeat: sv(rep),
      reprod: sv(op + inter),
      pValue,
      model: keep ? 'Interaction kept' : 'Interaction pooled',
      components: list.map(([source, v]) => ({
        source,
        variance: v,
        share: (100 * v) / all,
        sd: Math.sqrt(v),
        sv: k * Math.sqrt(v),
        svShare: sv(v),
        tolShare: tol(v),
      })),
    };
  },
  examples: [
    {
      title: 'Eight parts, three operators',
      inputs: { data: A, tolerance: 3 },
      outputs: {
        study: 8.947026123,
        contribution: 0.8004927644,
        ndc: 15,
        repeat: 8.14654462,
        reprod: 3.69906572,
        pValue: 0.8981829161,
        ofTol: 8.741411825,
        model: 'Interaction pooled',
      },
    },
    {
      title: 'Study with an interaction',
      inputs: { operators: 2, trials: 3, data: B },
      outputs: {
        study: 12.09823933,
        contribution: 1.46367395,
        ndc: 11,
        repeat: 4.512096485,
        reprod: 11.22534544,
        model: 'Interaction kept',
      },
    },
  ],
  refusals: [
    { inputs: { data: '1 2 3\n4 5 6' }, message: 'needs 6' },
    { inputs: { data: 'Part A B\n1 2 3' }, message: 'usable number' },
  ],
});

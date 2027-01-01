import { check, defineFormula, f, mean, stdev } from 'formulast';
import { normCdf, normSf } from '../_shared/dist';
import { d2, groups, movingRanges, spread } from '../_shared/spc';

const DATA = [
  10.0, 10.02, 10.01, 10.0, 9.99, 10.01, 10.03, 10.02, 10.03, 10.02, 10.02, 10.01, 9.97, 10.03,
  10.02, 10.02, 9.97, 9.97, 9.99, 10.0, 10.02, 10.01, 10.02, 10.0, 10.02, 10.02, 10.0, 10.05, 10.02,
  10.04,
];
const data = { source: 'data' };
const stats = { source: 'summary' };
const val = (label: string, help?: string) =>
  f.optional(f.number({ label, help, min: -1e9, max: 1e9 }));
const idx = (label: string, help?: string) => f.number({ label, help, decimals: 2 });

export default defineFormula({
  title: 'Process capability (Cp, Cpk)',
  summary: 'Compares process spread with specification limits and estimates defects per million.',
  about:
    'Capability indices show whether a process fits inside its tolerances. Cp and Cpk use short-term variation within subgroups, estimated from the average range, or from the moving range when values come one at a time. Pp and Ppk use the overall standard deviation, so a gap between Cpk and Ppk points to drift over time. Cpk also penalizes an off-center mean; 1.33 is a common minimum. Leave one limit empty for a one-sided specification. Expected defects assume a stable process with normally distributed output. The lower confidence bound uses Bissell’s approximation and is dependable from about 25 values up.',
  tags: [
    'cpk',
    'cp',
    'process capability',
    'ppk',
    'pp',
    'cpm',
    'six sigma',
    'ppm defects',
    'how to calculate cpk',
    'spc',
  ],
  equation:
    'Cp = (USL − LSL) ÷ 6σ\nCpk = min(USL − μ, μ − LSL) ÷ 3σ\nσ within = average range ÷ d2; Pp and Ppk use the overall σ\nCpm = (USL − LSL) ÷ (6√(σ² + (μ − T)²))\nlower bound = Cpk − 1.96√(1/(9n) + Cpk²/(2(n − 1)))',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook: What is process capability?',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section1/pmc16.htm',
    },
  ],
  inputs: {
    source: f.choice({
      label: 'Start from',
      default: 'data',
      options: { data: 'Measurements', summary: 'Mean and standard deviation' },
    }),
    values: f.list({
      label: 'Measurements in time order',
      of: f.number({ label: 'Value', min: -1e9, max: 1e9 }),
      max: 1000,
      default: [],
      when: data,
    }),
    subgroup: f.integer({
      label: 'Subgroup size',
      min: 1,
      max: 10,
      default: 1,
      when: data,
      help: 'Use 1 for individual readings. Otherwise values are grouped in order.',
    }),
    average: f.optional(f.number({ label: 'Process mean', min: -1e9, max: 1e9, when: stats })),
    within: f.optional(
      f.number({ label: 'Within standard deviation', min: 1e-9, max: 1e9, when: stats }),
    ),
    overall: f.optional(
      f.number({
        label: 'Overall standard deviation',
        min: 1e-9,
        max: 1e9,
        when: stats,
        help: 'Leave empty to reuse the within value.',
      }),
    ),
    n: f.optional(
      f.integer({
        label: 'Sample size',
        min: 2,
        max: 1e7,
        when: stats,
        help: 'Optional. Adds a confidence bound.',
      }),
    ),
    lsl: val('Lower specification limit'),
    usl: val('Upper specification limit'),
    target: f.optional(
      f.number({
        label: 'Target',
        min: -1e9,
        max: 1e9,
        advanced: true,
        help: 'Optional. Adds Cpm when both limits are given.',
      }),
    ),
  },
  outputs: {
    cpk: idx('Cpk'),
    cp: f.optional(idx('Cp')),
    ppk: idx('Ppk'),
    pp: f.optional(idx('Pp')),
    cpm: f.optional(idx('Cpm', 'Uses the overall standard deviation.')),
    ppm: f.number({ label: 'Expected defects, overall', unit: 'ppm', decimals: 1 }),
    ppmWithin: f.number({ label: 'Expected defects, within', unit: 'ppm', decimals: 1 }),
    observed: f.optional(
      f.number({ label: 'Observed defects in the data', unit: 'ppm', decimals: 0 }),
    ),
    cpkLow: f.optional(idx('Cpk lower bound (95% two-sided)')),
    verdict: f.text({ label: 'Reading' }),
    center: f.number({ label: 'Mean' }),
    sigmaWithin: f.number({ label: 'Within σ' }),
    sigmaOverall: f.number({ label: 'Overall σ' }),
  },
  compute: (i) => {
    const { lsl, usl } = i;
    check(lsl !== null || usl !== null, 'Enter at least one specification limit.', 'usl');
    check(
      lsl === null || usl === null || usl > lsl,
      'The upper limit must be above the lower limit.',
      'usl',
    );
    let m: number, sw: number, so: number, n: number | null;
    let observed: number | null = null;
    if (i.source === 'data') {
      const xs = i.values;
      check(xs.length >= 5, 'Enter at least five measurements.', 'values');
      check(
        xs.length % i.subgroup === 0,
        `The ${xs.length} values don’t divide into subgroups of ${i.subgroup}.`,
        'subgroup',
      );
      check(xs.length / i.subgroup >= 2, 'Enter at least two subgroups.', 'subgroup');
      m = mean(xs);
      so = stdev(xs);
      sw =
        i.subgroup === 1
          ? mean(movingRanges(xs)) / d2(2)
          : mean(groups(xs, i.subgroup).map(spread)) / d2(i.subgroup);
      check(
        sw > 1e-12 * Math.max(1, Math.abs(m)),
        'These measurements show no variation to measure.',
        'values',
      );
      n = xs.length;
      observed =
        (1e6 * xs.filter((x) => (lsl !== null && x < lsl) || (usl !== null && x > usl)).length) / n;
    } else {
      check(i.average !== null, 'Enter the process mean.', 'average');
      check(i.within !== null, 'Enter the standard deviation.', 'within');
      m = i.average!;
      sw = i.within!;
      so = i.overall ?? sw;
      n = i.n;
    }
    const width = lsl !== null && usl !== null ? usl - lsl : null;
    const k = (s: number) =>
      Math.min(
        usl === null ? Infinity : (usl - m) / (3 * s),
        lsl === null ? Infinity : (m - lsl) / (3 * s),
      );
    const out = (s: number) =>
      1e6 *
      Math.min(
        1,
        (lsl === null ? 0 : normCdf((lsl - m) / s)) + (usl === null ? 0 : normSf((usl - m) / s)),
      );
    const cpk = k(sw);
    return {
      cpk,
      cp: width === null ? null : width / (6 * sw),
      ppk: k(so),
      pp: width === null ? null : width / (6 * so),
      cpm: width === null || i.target === null ? null : width / (6 * Math.hypot(so, m - i.target)),
      ppm: out(so),
      ppmWithin: out(sw),
      observed,
      cpkLow:
        n === null
          ? null
          : cpk - 1.959963984540054 * Math.sqrt(1 / (9 * n) + (cpk * cpk) / (2 * (n - 1))),
      verdict:
        cpk >= 1.67
          ? 'Excellent (1.67 or more)'
          : cpk >= 1.33
            ? 'Capable (1.33 or more)'
            : cpk >= 1
              ? 'Marginal (between 1 and 1.33)'
              : 'Not capable (below 1)',
      center: m,
      sigmaWithin: sw,
      sigmaOverall: so,
    };
  },
  examples: [
    {
      title: 'Shaft diameter readings',
      inputs: { values: DATA, lsl: 9.9, usl: 10.1 },
      outputs: {
        cpk: 1.866890244,
        ppk: 1.53233238,
        ppm: 2.14804129,
        cp: 2.097629487,
        pp: 1.721721775,
        cpkLow: 1.371850038,
      },
    },
    {
      title: 'Same readings in subgroups of five',
      inputs: { values: DATA, subgroup: 5, lsl: 9.9, usl: 10.1 },
      outputs: { cpk: 1.800067565, cp: 2.022547826, cpkLow: 1.321699952 },
    },
    {
      title: 'NIST handbook example',
      inputs: { source: 'summary', average: 16, within: 2, n: 100, lsl: 8, usl: 20, target: 14 },
      outputs: {
        cpk: 0.6666666667,
        cp: 1,
        cpm: Math.SQRT1_2,
        ppm: 22781.80319,
        cpkLow: 0.5531277272,
      },
    },
    {
      title: 'Upper limit only',
      inputs: { source: 'summary', average: 50, within: 1.5, overall: 1.8, usl: 56 },
      outputs: { cpk: 1.333333333, ppk: 1.111111111, ppm: 429.0603332, cp: null },
    },
  ],
  refusals: [
    { inputs: { values: DATA }, message: 'specification limit' },
    {
      inputs: { source: 'summary', average: 5, within: 1, lsl: 6, usl: 4 },
      message: 'upper limit',
    },
  ],
});

import { check, defineFormula, f, mean, sum } from 'formulast';
import { d2, d3, groups, movingRanges, spread } from '../_shared/spc';

const lab = (p: string, x: string, c: string) => ({
  type: { p: { label: p }, xbar: { label: x }, c: { label: c } },
});

/** Western Electric rules, flagging the point that completes each pattern. */
function rules(z: number[], all: boolean): string[][] {
  return z.map((v, i) => {
    const hit: string[] = [];
    if (Math.abs(v) > 3 + 1e-12) hit.push('Beyond 3σ');
    if (!all || v === 0) return hit;
    const s = Math.sign(v);
    const count = (len: number, lim: number) =>
      z.slice(Math.max(0, i - len + 1), i + 1).filter((t) => s * t > lim).length;
    if (s * v > 2 && count(3, 2) >= 2) hit.push('2 of 3 beyond 2σ');
    if (s * v > 1 && count(5, 1) >= 4) hit.push('4 of 5 beyond 1σ');
    if (i >= 7 && count(8, 0) === 8) hit.push('8 in a row on one side');
    return hit;
  });
}

export default defineFormula({
  title: 'Control chart',
  summary:
    'Draws Shewhart control limits for measurements or defect counts and flags out-of-control points.',
  about:
    'A control chart separates ordinary process noise from changes worth investigating. Use I-MR for single readings, X̄-R for small subgroups of equal size, a p chart for the share of defective units, and a c chart for defect counts on equal amounts of product. Limits sit three standard deviations from the center and are estimated from the data you enter, so about 20 or more points are advisable. The Western Electric rules also catch smaller shifts, at the cost of more false alarms; each is flagged on the point that completes the pattern. The range chart is checked against its limits only. Count charts are unreliable when defects are rare.',
  tags: [
    'control chart',
    'spc',
    'xbar r chart',
    'i-mr chart',
    'p chart',
    'c chart',
    'shewhart',
    'western electric rules',
    'control limits',
    'statistical process control',
  ],
  equation:
    'I-MR: limits = mean ± 3 × MR̄ ÷ d2\nX̄-R: limits = grand mean ± 3 × R̄ ÷ (d2√n); range limits = R̄ × (1 ± 3 d3/d2)\np: limits = p̄ ± 3√(p̄(1 − p̄)/n)\nc: limits = c̄ ± 3√c̄',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook: What are variables control charts?',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc32.htm',
    },
    {
      title: 'NIST/SEMATECH e-Handbook: Shewhart X-bar and R charts',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc321.htm',
    },
    {
      title: 'NIST/SEMATECH e-Handbook: Individuals control charts',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc322.htm',
    },
    {
      title: 'NIST/SEMATECH e-Handbook: Counts control charts',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc331.htm',
    },
    {
      title: 'NIST/SEMATECH e-Handbook: Proportions control charts',
      url: 'https://www.itl.nist.gov/div898/handbook/pmc/section3/pmc332.htm',
    },
  ],
  chart: {
    type: 'line',
    table: 'points',
    x: 'point',
    y: ['value', 'center', 'ucl', 'lcl'],
    scale: 'fit',
    title: 'Control chart',
  },
  inputs: {
    type: f.choice({
      label: 'Chart type',
      default: 'imr',
      options: {
        imr: 'I-MR (individual readings)',
        xbar: 'X̄-R (subgroups)',
        p: 'p (defective units)',
        c: 'c (defect counts)',
      },
    }),
    values: f.list({
      label: 'Readings in time order',
      follows: lab(
        'Defective units in each sample',
        'Readings, subgroup by subgroup',
        'Defects in each sample',
      ),
      of: f.number({ label: 'Value', min: -1e9, max: 1e9 }),
      min: 2,
      max: 500,
    }),
    subgroup: f.integer({
      label: 'Readings per subgroup',
      min: 2,
      max: 10,
      default: 5,
      when: { type: 'xbar' },
    }),
    size: f.integer({
      label: 'Units inspected per sample',
      min: 1,
      max: 1e7,
      default: 100,
      when: { type: 'p' },
    }),
    tests: f.choice({
      label: 'Rules',
      default: 'weco',
      options: { weco: 'Western Electric rules', limits: 'Only points outside the limits' },
    }),
  },
  outputs: {
    signals: f.integer({ label: 'Points flagged' }),
    status: f.text({ label: 'Status' }),
    center: f.number({
      label: 'Center line',
      follows: { type: { p: { label: 'Center line (%)' } } },
    }),
    ucl: f.number({
      label: 'Upper control limit',
      follows: { type: { p: { label: 'Upper control limit (%)' } } },
    }),
    lcl: f.number({
      label: 'Lower control limit',
      follows: { type: { p: { label: 'Lower control limit (%)' } } },
    }),
    rangeCenter: f.optional(f.number({ label: 'Average range' })),
    rangeUcl: f.optional(f.number({ label: 'Range upper limit' })),
    rangeLcl: f.optional(f.number({ label: 'Range lower limit' })),
    flagged: f.table({
      label: 'Signals',
      max: 500,
      columns: {
        point: f.integer({ label: 'Point' }),
        value: f.number({ label: 'Value' }),
        rule: f.text({ label: 'Rule' }),
      },
    }),
    points: f.table({
      label: 'Chart data',
      max: 500,
      columns: {
        point: f.integer({ label: 'Point' }),
        value: f.number({ label: 'Value' }),
        center: f.number({ label: 'Center' }),
        ucl: f.number({ label: 'UCL' }),
        lcl: f.number({ label: 'LCL' }),
        range: f.optional(f.number({ label: 'Range' })),
      },
    }),
  },
  compute: ({ type, values, subgroup, size, tests }) => {
    let xs = values;
    let ranges: (number | null)[] = [];
    let center: number, sigma: number;
    let rc: number | null = null,
      ru: number | null = null,
      rl: number | null = null;
    const counts = type === 'p' || type === 'c';
    if (counts)
      check(
        values.every((v) => Number.isInteger(v) && v >= 0),
        'Counts must be whole numbers of zero or more.',
        'values',
      );
    if (type === 'imr' || type === 'xbar') {
      let n = 2;
      if (type === 'imr') ranges = [null, ...movingRanges(values)];
      else {
        check(
          values.length % subgroup === 0,
          `The ${values.length} readings don’t divide into subgroups of ${subgroup}.`,
          'subgroup',
        );
        check(values.length / subgroup >= 2, 'Enter at least two subgroups.', 'values');
        const g = groups(values, subgroup);
        xs = g.map(mean);
        ranges = g.map(spread);
        n = subgroup;
      }
      rc = mean(ranges.filter((r): r is number => r !== null));
      center = mean(xs);
      sigma = rc / d2(n) / (type === 'imr' ? 1 : Math.sqrt(n));
      ru = rc * (1 + (3 * d3(n)) / d2(n));
      rl = Math.max(0, rc * (1 - (3 * d3(n)) / d2(n)));
    } else if (type === 'p') {
      check(
        values.every((v) => v <= size),
        'A sample has more defective units than units inspected.',
        'values',
      );
      const p = sum(values) / (size * values.length);
      xs = values.map((v) => (100 * v) / size);
      center = 100 * p;
      sigma = 100 * Math.sqrt((p * (1 - p)) / size);
    } else {
      center = mean(values);
      sigma = Math.sqrt(center);
    }
    check(
      sigma > 1e-12 * Math.max(1, Math.abs(center)),
      'These values show no variation, so limits can’t be drawn.',
      'values',
    );
    let ucl = center + 3 * sigma;
    let lcl = center - 3 * sigma;
    if (counts) lcl = Math.max(0, lcl);
    if (type === 'p') ucl = Math.min(100, ucl);
    const hits = rules(
      xs.map((x) => (x - center) / sigma),
      tests === 'weco',
    );
    const flagged: { point: number; value: number; rule: string }[] = [];
    xs.forEach((value, i) => {
      const r = ranges[i];
      const hit = [...hits[i]];
      if (r !== undefined && r !== null && (r > ru! || r < rl!))
        hit.push('Range outside its limits');
      if (hit.length) flagged.push({ point: i + 1, value, rule: hit.join('; ') });
    });
    return {
      signals: flagged.length,
      status: flagged.length
        ? 'Signals found: look for a special cause'
        : 'In control under these rules',
      center,
      ucl,
      lcl,
      rangeCenter: rc,
      rangeUcl: ru,
      rangeLcl: rl,
      flagged,
      points: xs.map((value, i) => ({
        point: i + 1,
        value,
        center,
        ucl,
        lcl,
        range: ranges[i] ?? null,
      })),
    };
  },
  examples: [
    {
      title: 'Process shift on an I-MR chart',
      inputs: {
        values: [
          25.0, 25.6, 24.5, 25.5, 24.9, 24.9, 25.9, 25.1, 25.0, 25.4, 25.6, 25.0, 25.3, 24.5, 24.8,
          24.8, 24.3, 24.2, 24.2, 24.9, 25.9, 25.8, 26.0, 25.3, 26.0, 26.1, 26.4, 25.6,
        ],
      },
      outputs: {
        center: 25.23214286,
        ucl: 26.51224747,
        lcl: 23.95203824,
        rangeUcl: 1.572770665,
        signals: 7,
      },
    },
    {
      title: 'NIST flow rate example',
      inputs: {
        values: [49.6, 47.6, 49.9, 51.3, 47.8, 51.2, 52.6, 52.4, 53.6, 52.1],
        tests: 'limits',
      },
      outputs: { center: 50.81, ucl: 55.8041, lcl: 45.8159, rangeCenter: 1.8778, signals: 0 },
      tolerance: 0.005,
    },
    {
      title: 'X̄-R chart with subgroups of four',
      inputs: {
        type: 'xbar',
        subgroup: 4,
        values: [
          99.2, 96.0, 99.0, 95.6, 97.2, 102.2, 95.6, 101.6, 100.7, 99.4, 100.9, 101.1, 102.1, 99.5,
          98.8, 98.8, 98.0, 99.9, 98.4, 102.1, 96.3, 97.8, 98.1, 95.8, 103.8, 95.2, 99.4, 98.9,
          103.3, 96.0, 102.1, 98.5, 99.7, 98.7, 101.3, 97.7, 99.8, 100.7, 103.7, 95.2,
        ],
      },
      outputs: {
        center: 99.2025,
        ucl: 102.8163434,
        lcl: 95.58865665,
        rangeCenter: 4.96,
        rangeUcl: 11.31899104,
        signals: 0,
      },
    },
    {
      title: 'NIST p chart of wafer defects',
      inputs: {
        type: 'p',
        size: 50,
        values: [
          12, 15, 8, 10, 4, 7, 16, 9, 14, 10, 5, 6, 17, 12, 22, 8, 10, 5, 13, 11, 20, 18, 24, 15, 9,
          12, 7, 13, 9, 6,
        ],
      },
      outputs: {
        center: 23.13333333,
        ucl: 41.02391186,
        lcl: 5.242754807,
        signals: 4,
        flagged: [{ point: 15 }, { point: 22 }, { point: 23 }, { point: 24 }],
      },
    },
    {
      title: 'NIST c chart of wafer defects',
      inputs: {
        type: 'c',
        values: [
          16, 14, 28, 16, 12, 20, 10, 12, 10, 17, 19, 17, 14, 16, 15, 13, 14, 16, 11, 20, 11, 19,
          16, 31, 13,
        ],
      },
      outputs: {
        center: 16,
        ucl: 28,
        lcl: 4,
        signals: 1,
        flagged: [{ point: 24, rule: 'Beyond 3σ' }],
      },
    },
  ],
  refusals: [
    { inputs: { type: 'p', size: 10, values: [2, 11] }, message: 'more defective' },
    { inputs: { values: [5, 5, 5] }, message: 'no variation' },
  ],
});

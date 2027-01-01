import { check, defineFormula, f, type Grid, plural } from 'formulast';
import { chi2Sf } from 'formulast/lib/stats';
import {
  BIG,
  type Column,
  clip,
  maybe,
  moments,
  noiseGrid,
  noStray,
  out,
  ranks,
  readColumns,
  readValue,
  sheet,
} from '../_shared/w3-stats-data';

const ROWS = 1000;
const GROUPS = 20;
const SHOWN = 50;

const deliveries = sheet(`
North,South,East,West
17.0,27.1,21.6,47.5
18.7,34.7,31.7,31.5
18.6,30.7,24.4,25.9
22.6,39.6,39.0,27.3
14.7,26.0,26.8,38.0
41.5,29.2,31.4,37.8
20.2,33.2,25.4,45.0
27.6,32.5,31.7,45.9
27.8,21.2,31.7,14.2
29.6,33.2,24.4,36.7
27.1,30.3,19.6,28.9
23.8,29.6,23.3,38.6
27.4,30.1,,28.8
30.0,32.3,,
`);

const scores = sheet(`
Class,Score
Morning,72
Morning,85
Morning,78
Morning,90
Morning,66
Morning,81
Noon,64
Noon,70
Noon,75
Noon,69
Noon,58
Noon,73
Noon,71
Evening,88
Evening,92
Evening,79
Evening,95
Evening,84
`);

const latency = sheet(`
API,Search,Upload
42,180,950
55,240,1200
38,150,800
61,420,2600
47,210,1100
50,190,1500
120,900,7000
44,260,1350
58,230,1000
`);

type Method = 'linear' | 'exclusive' | 'hinges';

/** Quantile of sorted values by linear interpolation at position `at`. */
function interp(s: Float64Array, at: number) {
  const p = Math.min(s.length - 1, Math.max(0, at));
  const i = Math.floor(p);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (p - i) : s[i];
}

const mid = (s: Float64Array, a: number, b: number) => {
  const m = (a + b) / 2;
  return (s[Math.floor(m)] + s[Math.ceil(m)]) / 2;
};

function quartiles(s: Float64Array, how: Method): [number, number, number] {
  const n = s.length;
  const m = mid(s, 0, n - 1);
  if (how === 'hinges') {
    const h = Math.floor((n + 1) / 2);
    return [mid(s, 0, h - 1), m, mid(s, n - h, n - 1)];
  }
  const q = (p: number) => interp(s, how === 'linear' ? (n - 1) * p : (n + 1) * p - 1);
  return [q(0.25), m, q(0.75)];
}

/** Kruskal–Wallis H with the correction for ties. */
function kruskal(groups: Float64Array[]): number | null {
  if (groups.length < 2) return null;
  const all = groups.flatMap((g) => Array.from(g));
  const N = all.length;
  const r = ranks(all);
  let h = 0;
  let i = 0;
  for (const g of groups) {
    let t = 0;
    for (let j = 0; j < g.length; j++) t += r[i++];
    h += (t * t) / g.length;
  }
  h = (12 / (N * (N + 1))) * h - 3 * (N + 1);
  const s = Float64Array.from(all).sort();
  let ties = 0;
  for (let a = 0; a < N; ) {
    let b = a + 1;
    while (b < N && s[b] === s[a]) b++;
    const t = b - a;
    ties += t * t * t - t;
    a = b;
  }
  const fix = 1 - ties / (N * N * N - N);
  return N > 1 && ties < N * N * N - N ? Math.max(0, h / fix) : null;
}

const GROUPING =
  /(^|[^a-z])(group|grp|year|yr|class|category|cat|cohort|batch|lot|treatment|arm|cluster|segment|site|team|quarter|month|week|season|decade|grade|level|stage|phase|region|zone|store|shift|ward|trial|condition|variant|version|type|code|bin|bucket|tier|band|block|plot|dose|dosage|school|dept|department|machine|line|wave|round)s?($|[^a-z])/i;

/** How a numeric column's values repeat. */
function repeats(c: Column) {
  const seen = new Map<number, number>();
  let n = 0;
  let runs = 0;
  let whole = true;
  let lo = Infinity;
  let hi = -Infinity;
  let prev: number | null = null;
  for (const v of c.numbers) {
    if (v === null) continue;
    n++;
    seen.set(v, (seen.get(v) ?? 0) + 1);
    if (v !== prev) runs++;
    prev = v;
    if (!Number.isInteger(v)) whole = false;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const k = seen.size;
  return {
    k,
    n,
    lo,
    hi,
    whole,
    coded: k >= 2 && k <= GROUPS && n >= 2 * k,
    strict: whole && k >= 2 && k <= GROUPS && n >= 3 * k && [...seen.values()].every((m) => m > 1),
    runs: runs === k,
    full: n === c.numbers.length,
  };
}

/** Which of two columns names the groups (-1 for neither), and any column that might. */
function groupColumn(cols: Column[], layout: string): { at: number; hint: number } {
  const none = { at: -1, hint: -1 };
  if (layout === 'wide' || cols.length !== 2) return layout === 'long' ? { at: 0, hint: -1 } : none;
  const words = (c: Column) => c.kind === 'text' && c.stray < 0;
  for (const i of [0, 1])
    if (words(cols[i]) && cols[1 - i].kind === 'number') return { at: i, hint: -1 };
  if (cols.some((c) => c.kind !== 'number')) return layout === 'long' ? { at: 0, hint: -1 } : none;

  const r = cols.map(repeats);
  const named = [0, 1].filter((i) => GROUPING.test(cols[i].name) && r[i].coded);
  if (named.length === 1) return { at: named[0], hint: -1 };
  if (layout === 'long') return { at: 0, hint: -1 };
  if (named.length === 2 && r[0].k !== r[1].k) return { at: r[0].k < r[1].k ? 0 : 1, hint: -1 };

  const [a, b] = r;
  const apart = a.hi < b.lo || b.hi < a.lo;
  if (
    a.strict &&
    a.full &&
    b.full &&
    !b.strict &&
    b.k > a.k &&
    (apart || (a.runs && b.k >= 2 * a.k))
  )
    return { at: 0, hint: -1 };
  const hint = [0, 1].find(
    (i) => r[i].coded && r[i].whole && r[i].k < r[1 - i].k && !r[1 - i].coded,
  );
  return { at: -1, hint: hint ?? -1 };
}

const longProbe = (): Grid => ({
  columns: ['g', 'v'],
  rows: noiseGrid(ROWS, 1).rows.map((r, i) => [`G${i % GROUPS}`, r[0]]),
});

const box = {
  type: 'box' as const,
  table: 'groups',
  title: 'Distributions by group',
  x: 'group',
  low: 'low',
  q1: 'q1',
  median: 'median',
  q3: 'q3',
  high: 'high',
  outliers: 'outliers',
  lines: [{ y: 'reference', label: 'Reference' }],
  open: true,
};

export default defineFormula({
  title: 'Box plot comparison',
  summary: 'Compares the spread of several groups side by side and flags unusual values.',
  about:
    'Each box spans the middle half of a group, from the first to the third quartile, with a line at the median. Whiskers reach the furthest values within 1.5 interquartile ranges of the box, and values beyond are outliers. Quartiles differ between tools. The default interpolates at position (n − 1)p + 1, the inclusive method of spreadsheets and R’s type 7. The exclusive method uses (n + 1)p, R’s type 6. Tukey’s hinges take the median of each half, sharing the middle value when n is odd. The Kruskal–Wallis test, corrected for ties, asks whether the groups come from the same distribution and assumes independent observations; it is rough below five values per group. Paste one column per group, or two columns of group and value in either order. Repeated numeric codes count as groups when the header suggests it (year, group, batch) or they stand apart from the values. Blanks and NA are skipped.',
  tags: [
    'box and whisker plot',
    'boxplot',
    'quartiles',
    'interquartile range',
    'five number summary',
    'kruskal wallis',
    'compare distributions',
    'compare groups',
    'which group is more spread out',
  ],
  equation:
    'IQR = Q3 − Q1\nfences: Q1 − k·IQR and Q3 + k·IQR, usually k = 1.5\nH = 12 ÷ (N(N + 1)) Σ Rᵢ² ÷ nᵢ − 3(N + 1)\nH ÷ (1 − Σ(t³ − t) ÷ (N³ − N))',
  sources: [
    {
      title: 'R. J. Hyndman and Y. Fan, Sample quantiles in statistical packages (1996)',
      url: 'https://doi.org/10.1080/00031305.1996.10473566',
    },
    {
      title: 'NIST/SEMATECH e-Handbook of Statistical Methods, 7.2.6.2 Percentiles',
      url: 'https://www.itl.nist.gov/div898/handbook/prc/section2/prc262.htm',
    },
    {
      title:
        'W. H. Kruskal and W. A. Wallis, Use of ranks in one-criterion variance analysis (1952)',
      url: 'https://doi.org/10.1080/01621459.1952.10483441',
    },
  ],
  inputs: {
    data: f.grid({
      label: 'Data',
      help: 'One column per group, or two columns holding each value’s group and the value, in either order. Set the layout below if numeric group codes are misread.',
      min: 1,
      max: ROWS,
      maxColumns: GROUPS,
    }),
    sort: f.choice({
      label: 'Order of groups',
      default: 'given',
      options: {
        given: 'As entered',
        rising: 'Median, low to high',
        falling: 'Median, high to low',
      },
    }),
    reference: f.optional(
      f.number({
        label: 'Reference line',
        help: 'A target or limit to draw across the chart.',
        min: -BIG,
        max: BIG,
      }),
    ),
    layout: f.choice({
      label: 'Layout of the data',
      help: 'With two numeric columns, the group column comes first unless only the second is named like one.',
      default: 'auto',
      options: {
        auto: 'Detect automatically',
        wide: 'One column per group',
        long: 'Group and value columns',
      },
    }),
    method: f.choice({
      label: 'Quartile method',
      default: 'linear',
      advanced: true,
      options: {
        linear: 'Inclusive (type 7)',
        exclusive: 'Exclusive (type 6)',
        hinges: 'Tukey’s hinges',
      },
    }),
    whiskers: f.choice({
      label: 'Whiskers',
      default: 'tukey',
      advanced: true,
      options: { tukey: 'To the last value inside the fences', range: 'Minimum to maximum' },
    }),
    fence: f.number({
      label: 'Fence distance in IQRs',
      min: 0.5,
      max: 5,
      step: 0.5,
      default: 1.5,
      advanced: true,
      when: { whiskers: 'tukey' },
    }),
    scale: f.choice({
      label: 'Scale',
      default: 'linear',
      advanced: true,
      options: { linear: 'Linear', log: 'Logarithmic' },
    }),
  },
  outputs: {
    medianGap: maybe('Gap between highest and lowest median'),
    overallMedian: out('Median of all values'),
    highest: f.optional(f.text({ label: 'Highest median' })),
    lowest: f.optional(f.text({ label: 'Lowest median' })),
    widest: f.optional(f.text({ label: 'Widest middle half' })),
    outlierCount: f.optional(f.integer({ label: 'Outliers' })),
    kruskalH: maybe('Kruskal–Wallis H'),
    kruskalP: maybe('Kruskal–Wallis p-value'),
    count: f.integer({ label: 'Values' }),
    notes: f.optional(f.text({ label: 'Notes' })),
    groups: f.table({
      label: 'Summary by group',
      columns: {
        group: f.text({ label: 'Group' }),
        n: f.integer({ label: 'Count' }),
        median: out('Median'),
        q1: out('Q1'),
        q3: out('Q3'),
        iqr: out('IQR'),
        low: out('Low whisker'),
        high: out('High whisker'),
        min: out('Min'),
        max: out('Max'),
        outliers: f.optional(f.text({ label: 'Outliers' })),
      },
    }),
    spread: f.table({
      label: 'Means and spread',
      columns: {
        group: f.text({ label: 'Group' }),
        mean: out('Mean'),
        sd: maybe('Std. deviation'),
        range: out('Range'),
        outliers: f.optional(f.integer({ label: 'Outliers' })),
        difference: out('Median − overall'),
      },
    }),
  },
  chart: [
    { ...box, when: { scale: 'linear' } },
    { ...box, scale: 'log', when: { scale: 'log' } },
  ],
  compute: ({ data, sort, reference, layout, method, whiskers, fence, scale }) => {
    const notes: string[] = [];
    const found = new Map<string, number[]>();
    check(
      layout !== 'long' || data.columns.length === 2,
      'This layout needs exactly two columns: group and value.',
      'data',
    );
    const cols = readColumns(data, 'data');
    const { at, hint } = groupColumn(cols, layout);
    if (at >= 0) {
      if (layout === 'auto' && cols[at].kind === 'number')
        notes.push(
          `Grouped by the codes in “${clip(cols[at].name)}”. To compare the two columns, set the layout to one column per group.`,
        );
      const vname = data.columns[1 - at].trim() || 'Value';
      let skipped = 0;
      data.rows.forEach((r, i) => {
        const v = readValue(r[1 - at], i, vname, 'data');
        check(
          typeof v !== 'string',
          `Row ${i + 1} of “${clip(vname)}” has “${clip(String(v), 30)}”, which isn’t a number.`,
          'data',
        );
        const g = r[at] === null ? '' : clip(String(r[at]).trim(), 80);
        if (v === null || !g) {
          if (v !== null || g) skipped++;
          return;
        }
        let xs = found.get(g);
        if (!xs) {
          check(found.size < GROUPS, `Compare at most ${GROUPS} groups.`, 'data');
          xs = [];
          found.set(g, xs);
        }
        xs.push(v);
      });
      if (skipped) notes.push(`Skipped ${plural(skipped, 'incomplete row')}.`);
    } else {
      if (hint >= 0)
        notes.push(
          `Compared the two columns. If “${clip(cols[hint].name)}” holds group codes, set the layout to group and value columns${hint ? ' and put that column first' : ''}.`,
        );
      const left: string[] = [];
      for (const c of cols) {
        noStray(c, 'data');
        if (c.kind === 'number')
          found.set(
            c.name,
            c.numbers.filter((v): v is number => v !== null),
          );
        else left.push(clip(c.name));
      }
      if (left.length) notes.push(`Left out ${clip(left.join(', '), 200)} (text or empty).`);
    }
    check(found.size, 'Enter at least one group of numbers.', 'data');

    const sets = [...found].map(([name, xs]) => ({ name, s: Float64Array.from(xs).sort() }));
    const all = Float64Array.from(sets.flatMap((g) => Array.from(g.s))).sort();
    if (scale === 'log') {
      check(all[0] > 0, 'A logarithmic scale needs every value above zero.', 'scale');
      check(
        reference === null || reference > 0,
        'On a logarithmic scale the reference must be above zero.',
        'reference',
      );
    }
    const overall = mid(all, 0, all.length - 1);
    const tukey = whiskers === 'tukey';
    let total = 0;
    let trimmed = false;

    const rows = sets.map(({ name, s }) => {
      const n = s.length;
      const [q1, median, q3] = quartiles(s, method);
      const iqr = q3 - q1;
      let a = 0;
      let b = n - 1;
      if (tukey) {
        const [lo, hi] = [q1 - fence * iqr, q3 + fence * iqr];
        while (a < n - 1 && s[a] < lo) a++;
        while (b > 0 && s[b] > hi) b--;
      }
      const outside = a + (n - 1 - b);
      total += outside;
      let listed = [...s.subarray(0, a), ...s.subarray(b + 1)];
      if (listed.length > SHOWN) {
        trimmed = true;
        const below = Math.min(a, Math.max(SHOWN / 2, SHOWN - (n - 1 - b)));
        listed = [...s.subarray(0, below), ...s.subarray(n - (SHOWN - below))];
      }
      const m = moments(s);
      return {
        box: {
          group: name,
          n,
          median,
          q1,
          q3,
          iqr,
          low: Math.min(s[a], q1),
          high: Math.max(s[b], q3),
          min: s[0],
          max: s[n - 1],
          outliers: listed.length ? listed.map((v) => Number(v.toPrecision(10))).join(', ') : null,
        },
        more: {
          group: name,
          mean: m.mean,
          sd: n > 1 ? Math.sqrt(m.ss / (n - 1)) : null,
          range: s[n - 1] - s[0],
          outliers: tukey ? outside : null,
          difference: median - overall,
        },
      };
    });
    if (trimmed) notes.push(`Only the ${SHOWN} most extreme outliers of a group are listed.`);
    if (sets.some((g) => g.s.length < 5))
      notes.push('Groups with fewer than five values give rough quartiles.');

    const pick = (key: 'median' | 'iqr', sign: number) =>
      rows.reduce((best, r) => (sign * (r.box[key] - best.box[key]) > 0 ? r : best)).box;
    const top = pick('median', 1);
    const bottom = pick('median', -1);
    const many = rows.length > 1;
    if (sort !== 'given')
      rows.sort((p, q) => (sort === 'rising' ? 1 : -1) * (p.box.median - q.box.median));
    const H = kruskal(sets.map((g) => g.s));

    return {
      medianGap: many ? top.median - bottom.median : null,
      overallMedian: overall,
      highest: many ? top.group : null,
      lowest: many ? bottom.group : null,
      widest: many ? pick('iqr', 1).group : null,
      outlierCount: tukey ? total : null,
      kruskalH: H,
      kruskalP: H === null ? null : chi2Sf(H, sets.length - 1),
      count: all.length,
      notes: notes.length ? notes.join(' ') : null,
      groups: rows.map((r) => r.box),
      spread: rows.map((r) => r.more),
    };
  },
  checks: {
    'Each box is in order': (o) =>
      o.groups.every(
        (g) =>
          g.min <= g.low &&
          g.low <= g.q1 &&
          g.q1 <= g.median &&
          g.median <= g.q3 &&
          g.q3 <= g.high &&
          g.high <= g.max,
      ),
    'Counts add up': (o) => o.groups.reduce((t, g) => t + g.n, 0) === o.count,
  },
  probes: [{ data: noiseGrid(500, GROUPS) }, { data: longProbe() }],
  examples: [
    {
      title: 'Delivery times by region',
      inputs: { data: deliveries },
      outputs: {
        medianGap: 11.25,
        overallMedian: 29.2,
        highest: 'West',
        lowest: 'North',
        widest: 'West',
        outlierCount: 3,
        kruskalH: 11.94133846,
        kruskalP: 0.007586835525,
        count: 53,
        groups: [
          {
            group: 'North',
            n: 14,
            median: 25.45,
            q1: 19.075,
            q3: 27.75,
            iqr: 8.675,
            low: 14.7,
            high: 30.0,
            min: 14.7,
            max: 41.5,
          },
          {
            group: 'South',
            n: 14,
            median: 30.5,
            q1: 29.3,
            q3: 33.025,
            iqr: 3.725,
            low: 26.0,
            high: 34.7,
            min: 21.2,
            max: 39.6,
          },
          {
            group: 'East',
            n: 12,
            median: 26.1,
            q1: 24.125,
            q3: 31.7,
            iqr: 7.575,
            low: 19.6,
            high: 39.0,
            min: 19.6,
            max: 39.0,
          },
          {
            group: 'West',
            n: 13,
            median: 36.7,
            q1: 28.8,
            q3: 38.6,
            iqr: 9.8,
            low: 14.2,
            high: 47.5,
            min: 14.2,
            max: 47.5,
          },
        ],
        spread: [
          {
            group: 'North',
            mean: 24.75714286,
            sd: 6.924506568,
            range: 26.8,
            outliers: 1,
            difference: -3.75,
          },
          {
            group: 'South',
            mean: 30.69285714,
            sd: 4.32158523,
            range: 18.4,
            outliers: 2,
            difference: 1.3,
          },
          {
            group: 'East',
            mean: 27.58333333,
            sd: 5.55367746,
            range: 19.4,
            outliers: 0,
            difference: -3.1,
          },
          {
            group: 'West',
            mean: 34.31538462,
            sd: 9.417611707,
            range: 33.3,
            outliers: 0,
            difference: 7.5,
          },
        ],
      },
    },
    {
      title: 'Scores listed by class',
      inputs: { data: scores, sort: 'falling', method: 'exclusive', reference: 70, fence: 1 },
      outputs: {
        medianGap: 18.0,
        overallMedian: 76.5,
        highest: 'Evening',
        lowest: 'Noon',
        widest: 'Morning',
        outlierCount: 0,
        kruskalH: 10.04795322,
        kruskalP: 0.006578315245,
        count: 18,
        groups: [
          {
            group: 'Evening',
            n: 5,
            median: 88.0,
            q1: 81.5,
            q3: 93.5,
            iqr: 12.0,
            low: 79.0,
            high: 95.0,
            min: 79.0,
            max: 95.0,
          },
          {
            group: 'Morning',
            n: 6,
            median: 79.5,
            q1: 70.5,
            q3: 86.25,
            iqr: 15.75,
            low: 66.0,
            high: 90.0,
            min: 66.0,
            max: 90.0,
          },
          {
            group: 'Noon',
            n: 7,
            median: 70.0,
            q1: 64.0,
            q3: 73.0,
            iqr: 9.0,
            low: 58.0,
            high: 75.0,
            min: 58.0,
            max: 75.0,
          },
        ],
        spread: [
          {
            group: 'Evening',
            mean: 87.6,
            sd: 6.348228099,
            range: 16,
            outliers: 0,
            difference: 11.5,
          },
          {
            group: 'Morning',
            mean: 78.66666667,
            sd: 8.710147339,
            range: 24,
            outliers: 0,
            difference: 3.0,
          },
          {
            group: 'Noon',
            mean: 68.57142857,
            sd: 5.798193479,
            range: 17,
            outliers: 0,
            difference: -6.5,
          },
        ],
      },
    },
    {
      title: 'Response times on a log scale',
      inputs: { data: latency, scale: 'log', method: 'hinges', whiskers: 'range' },
      outputs: {
        medianGap: 1150.0,
        overallMedian: 230.0,
        highest: 'Upload',
        lowest: 'API',
        widest: 'Upload',
        outlierCount: null,
        kruskalH: 22.86067019,
        kruskalP: 1.086096817e-5,
        count: 27,
        groups: [
          {
            group: 'API',
            n: 9,
            median: 50.0,
            q1: 44.0,
            q3: 58.0,
            iqr: 14.0,
            low: 38.0,
            high: 120.0,
            min: 38.0,
            max: 120.0,
          },
          {
            group: 'Search',
            n: 9,
            median: 230.0,
            q1: 190.0,
            q3: 260.0,
            iqr: 70.0,
            low: 150.0,
            high: 900.0,
            min: 150.0,
            max: 900.0,
          },
          {
            group: 'Upload',
            n: 9,
            median: 1200.0,
            q1: 1000.0,
            q3: 1500.0,
            iqr: 500.0,
            low: 800.0,
            high: 7000.0,
            min: 800.0,
            max: 7000.0,
          },
        ],
        spread: [
          {
            group: 'API',
            mean: 57.22222222,
            sd: 24.73245731,
            range: 82,
            outliers: null,
            difference: -180.0,
          },
          {
            group: 'Search',
            mean: 308.8888889,
            sd: 234.7575582,
            range: 750,
            outliers: null,
            difference: 0.0,
          },
          {
            group: 'Upload',
            mean: 1944.444444,
            sd: 1968.413772,
            range: 6200,
            outliers: null,
            difference: 970.0,
          },
        ],
      },
    },
  ],
  refusals: [{ inputs: { data: sheet('a,b\n0,1\n2,3'), scale: 'log' }, message: 'above zero' }],
});

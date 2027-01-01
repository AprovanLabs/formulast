import { check, defineFormula, f, plural, sum } from 'formulast';
import { random } from 'formulast/lib/random';
import {
  type Column,
  clip,
  completeRows,
  moments,
  noiseGrid,
  noStray,
  out,
  readColumns,
  sheet,
} from '../_shared/w3-stats-data';
import {
  components,
  distances,
  type Grouping,
  kmeans,
  MAX_STEPS,
  REFERENCES,
  silhouettes,
} from './kmeans';

const ROWS = 200;
const COLS = 8;
const MOST = 8;
const WORK = 140_000;
const SEARCH = 6;

const customers = sheet(`
Orders,Basket,Tenure
4,28,1.2
3,36,1.3
3,30,1.4
4,161,3.6
15,45,2.6
15,53,3.1
18,47,2.3
11,45,3.0
15,51,2.0
2,22,1.4
13,40,3.4
2,33,1.1
3,27,1.3
4,218,6.8
4,154,7.2
4,32,1.0
11,36,3.1
4,192,5.5
3,131,4.5
3,178,4.7
3,28,1.5
5,180,5.3
13,38,2.9
11,53,3.4
10,44,2.3
4,159,6.7
12,56,3.1
4,140,7.7
12,36,2.9
3,31,1.4
4,139,7.1
2,32,1.2
13,38,2.8
3,167,4.7
4,156,6.3
12,42,2.6
`);

const towns = sheet(`
Town,Rent,Commute
Alder,820,52
Birch,1450,24
Cedar,760,48
Elm,2100,14
Fir,1390,28
Hazel,880,55
Larch,1980,18
Maple,1520,21
Oak,790,45
Pine,2050,12
Rowan,1410,30
Willow,860,50
`);

const avg = (a: ArrayLike<number>) => {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += a[i];
  return t / a.length;
};

const strength = (s: number) =>
  s > 0.7 ? 'Strong' : s > 0.5 ? 'Reasonable' : s > 0.25 ? 'Weak' : 'No clear structure';

const score = (label: string, help?: string) => f.number({ label, help, decimals: 3 });

export default defineFormula({
  title: 'Cluster analysis',
  summary: 'Groups similar rows of a table with k-means and shows what sets each group apart.',
  about: `K-means places centers so that each row sits close to the center of its group. Starts are chosen by k-means++, and the tightest of several starts is kept, each limited to ${MAX_STEPS} steps. Standardizing divides each column by its standard deviation (dividing by n), so columns in different units count equally. The silhouette score runs from −1 to 1; above 0.5 suggests clear groups and below 0.25 little structure. Beyond ${REFERENCES} rows each score is measured against ${REFERENCES} evenly spaced rows. Automatic mode tries 2 to ${SEARCH} groups and keeps the best score. With more than two columns the chart shows the first two principal components, while grouping uses every column. The first text column names the rows, constant columns are ignored, and rows with blanks are dropped. Groups are numbered from left to right on the chart. K-means favors round groups and may find a local optimum, so try another seed.`,
  tags: [
    'k-means',
    'kmeans clustering',
    'segmentation',
    'customer segmentation',
    'silhouette score',
    'unsupervised learning',
    'pca',
    'find groups in my data',
    'how many clusters are there',
  ],
  equation:
    'minimize Σ ‖xᵢ − μ(cᵢ)‖²\nz = (x − mean) ÷ σ\nsilhouette s = (b − a) ÷ max(a, b)\na = mean distance within the group, b = to the nearest other group',
  sources: [
    {
      title: 'D. Arthur and S. Vassilvitskii, k-means++: The advantages of careful seeding (2007)',
      url: 'https://theory.stanford.edu/~sergei/papers/kMeansPP-soda.pdf',
    },
    {
      title: 'P. J. Rousseeuw, Silhouettes: a graphical aid to cluster analysis (1987)',
      url: 'https://doi.org/10.1016/0377-0427(87)90125-7',
    },
    {
      title: 'G. Hamerly, Making k-means even faster (2010)',
      url: 'https://doi.org/10.1137/1.9781611972801.12',
    },
  ],
  inputs: {
    data: f.grid({
      label: 'Data',
      help: 'One item per row and one measurement per column. A text column can name the rows.',
      min: 3,
      max: ROWS,
      maxColumns: 10,
    }),
    mode: f.choice({
      label: 'How many clusters',
      default: 'fixed',
      options: { fixed: 'Choose a number', auto: 'Find the clearest' },
    }),
    k: f.integer({ label: 'Clusters', min: 2, max: MOST, default: 3, when: { mode: 'fixed' } }),
    standardize: f.boolean({
      label: 'Standardize columns',
      help: 'Turn off only when all columns share one unit and scale.',
      default: true,
    }),
    seed: f.seed(),
    starts: f.integer({
      label: 'Random starts',
      help: 'Large tables may get fewer starts to stay within a fixed amount of work.',
      min: 1,
      max: 30,
      default: 10,
      advanced: true,
    }),
  },
  outputs: {
    silhouette: score('Silhouette score'),
    clusters: f.integer({ label: 'Clusters found' }),
    structure: f.text({ label: 'Separation' }),
    explained: f.percent({
      label: 'Variation between clusters',
      decimals: 1,
      help: 'Share of the total squared spread that lies between the cluster centers.',
    }),
    inertia: out('Within-cluster sum of squares'),
    rowsUsed: f.integer({ label: 'Rows used' }),
    converged: f.boolean({ label: 'Settled within the step limit' }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    notes: f.optional(f.text({ label: 'Notes' })),
    summary: f.table({
      label: 'Clusters',
      columns: {
        cluster: f.text({ label: 'Cluster' }),
        size: f.integer({ label: 'Rows' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        silhouette: score('Silhouette'),
        typical: f.text({ label: 'Most typical', help: 'The row closest to the center.' }),
      },
    }),
    centers: f.grid({
      label: 'Cluster averages',
      labels: true,
      of: f.number({ label: 'Average' }),
    }),
    profile: f.grid({
      label: 'Profiles in standard deviations',
      labels: true,
      of: f.number({ label: 'Standard deviations from the overall mean', decimals: 2 }),
    }),
    assignments: f.table({
      label: 'Assignments',
      max: ROWS,
      columns: {
        row: f.integer({ label: 'Row' }),
        name: f.optional(f.text({ label: 'Name' })),
        cluster: f.integer({ label: 'Cluster' }),
        distance: out('Distance to center'),
        silhouette: score('Silhouette'),
        x: out('Horizontal position'),
        y: out('Vertical position'),
      },
    }),
    scores: f.table({
      label: 'Scores by number of clusters',
      columns: {
        k: f.integer({ label: 'Clusters' }),
        silhouette: score('Silhouette'),
        inertia: out('Within-cluster sum of squares'),
      },
    }),
    axes: f.hidden(f.list({ label: 'Chart axes', of: f.text({ label: 'Axis' }) })),
  },
  headline: { mode: { auto: 'clusters' } },
  chart: [
    {
      type: 'scatter',
      table: 'assignments',
      title: 'Clusters',
      x: 'x',
      y: ['y'],
      group: 'cluster',
      label: 'name',
    },
    {
      type: 'heatmap',
      table: 'profile',
      title: 'How each cluster differs from average',
      center: 0,
    },
    {
      type: 'line',
      table: 'scores',
      title: 'Silhouette by number of clusters',
      x: 'k',
      y: ['silhouette'],
      when: { mode: 'auto' },
    },
  ],
  compute: ({ data, mode, k, standardize, seed, starts }) => {
    const notes: string[] = [];
    const left: string[] = [];
    let names: Column | null = null;
    let cols: Column[] = [];
    for (const c of readColumns(data, 'data')) {
      noStray(c, 'data');
      if (c.kind === 'number') cols.push(c);
      else if (c.kind === 'text' && !names) names = c;
      else left.push(clip(c.name));
    }
    check(cols.length, 'Enter at least one column of numbers.', 'data');
    const rows = completeRows(cols, data.rows.length);
    const n = rows.length;
    check(n >= 3, 'At least three rows need a value in every column of numbers.', 'data');
    if (n < data.rows.length)
      notes.push(`Dropped ${plural(data.rows.length - n, 'row')} with missing values.`);
    let raw = cols.map((c) => rows.map((i) => c.numbers[i]!));
    let stats = raw.map((xs) => moments(xs));
    const keep = cols
      .map((_, j) => j)
      .filter((j) => {
        if (!stats[j].ss) left.push(clip(cols[j].name));
        return stats[j].ss > 0;
      });
    check(keep.length, 'Every row is the same, so there is nothing to group.', 'data');
    cols = keep.map((j) => cols[j]);
    raw = keep.map((j) => raw[j]);
    stats = keep.map((j) => stats[j]);
    if (left.length)
      notes.push(`Left out ${clip(left.join(', '), 200)} (text, empty, or constant).`);
    const d = cols.length;
    check(d <= COLS, `Use at most ${COLS} columns of numbers.`, 'data');

    const sd = stats.map((m) => Math.sqrt(m.ss / n));
    // Without standardizing, one common factor keeps the arithmetic in a safe range.
    const common = Math.max(...sd);
    const unit = standardize ? sd : sd.map(() => common);
    const x = new Float64Array(n * d);
    for (let j = 0; j < d; j++)
      for (let i = 0; i < n; i++) x[i * d + j] = stats[j].dev[i] / unit[j];
    const pts = { x, n, d };
    const back = standardize ? 1 : common;

    const distinct = new Set(rows.map((_, i) => raw.map((c) => c[i]).join(','))).size;
    const top = Math.min(MOST, n - 1, distinct);
    check(top >= 2, 'At least two rows must differ.', 'data');
    if (mode === 'fixed')
      check(
        k <= top,
        distinct < n && k <= n - 1
          ? `Only ${distinct} rows differ from one another, so use at most ${distinct} clusters.`
          : `With ${n} rows, use at most ${top} clusters.`,
        'k',
      );

    const rng = random(seed);
    const m = distances(pts);
    const tries =
      mode === 'auto' ? Array.from({ length: Math.min(top, SEARCH) - 1 }, (_, i) => i + 2) : [k];
    let best!: Grouping;
    let sil!: Float64Array;
    let mean = -Infinity;
    let fewest = starts;
    // Work one number of clusters leaves over passes to the next.
    let pool = mode === 'auto' ? WORK * 1.3 : WORK;
    let weight = sum(tries);
    const scores = tries.map((t) => {
      const { best: g, done, used } = kmeans(pts, t, starts, rng, (pool * t) / weight);
      pool = Math.max(0, pool - used);
      weight -= t;
      fewest = Math.min(fewest, done);
      const s = silhouettes(m, g.labels, t);
      const a = avg(s);
      if (a > mean + 1e-12) [best, sil, mean] = [g, s, a];
      return { k: t, silhouette: a, inertia: g.inertia * back * back };
    });
    if (n > REFERENCES)
      notes.push(`Silhouettes are estimated against ${REFERENCES} evenly spaced rows.`);
    if (fewest < starts)
      notes.push(`Used as few as ${plural(fewest, 'start')} to fit the work limit.`);
    const K = best.k;

    // Chart positions.
    let px: number[];
    let py: number[];
    let axes: string[];
    if (d <= 2) {
      px = raw[0];
      py = d === 2 ? raw[1] : rows.map(() => 0);
      axes = [cols[0].name, d === 2 ? cols[1].name : ''];
    } else {
      const pc = components(pts);
      const total = sum(pc.map((c) => c.value));
      const onto = (v: number[]) =>
        rows.map((_, i) => {
          let s = 0;
          for (let j = 0; j < d; j++) s += x[i * d + j] * v[j];
          return s * back;
        });
      px = onto(pc[0].vector);
      py = onto(pc[1].vector);
      axes = [0, 1].map(
        (i) => `Component ${i + 1} (${Math.round((100 * pc[i].value) / total)}% of variation)`,
      );
    }

    const size = new Array<number>(K).fill(0);
    const mid = new Array<number>(K).fill(0);
    const midY = new Array<number>(K).fill(0);
    for (let i = 0; i < n; i++) {
      const c = best.labels[i];
      size[c]++;
      mid[c] += px[i];
      midY[c] += py[i];
    }
    const rank = size
      .map((_, c) => c)
      .sort((a, b) => mid[a] / size[a] - mid[b] / size[b] || midY[a] / size[a] - midY[b] / size[b]);
    const number = new Array<number>(K);
    rank.forEach((c, i) => {
      number[c] = i;
    });

    const nameOf = (i: number) =>
      names ? clip(names.text[rows[i]] ?? `Row ${rows[i] + 1}`, 60) : null;
    const total = new Array<number>(K).fill(0);
    const closest = new Array<number>(K).fill(-1);
    const gap = new Array<number>(n);
    const assignments = rows.map((r, i) => {
      const c = best.labels[i];
      const g = number[c];
      let e = 0;
      for (let j = 0; j < d; j++) e += (x[i * d + j] - best.centers[c * d + j]) ** 2;
      gap[i] = Math.sqrt(e);
      total[g] += sil[i];
      if (closest[g] < 0 || gap[i] < gap[closest[g]]) closest[g] = i;
      return {
        row: r + 1,
        name: nameOf(i),
        cluster: g + 1,
        distance: gap[i] * back,
        silhouette: sil[i],
        x: px[i],
        y: py[i],
      };
    });
    const labels = rank.map((_, g) => `Cluster ${g + 1}`);
    const columns = cols.map((c) => c.name);
    const at = (c: number, j: number) => best.centers[c * d + j] * unit[j];
    let spread = 0;
    for (let i = 0; i < x.length; i++) spread += x[i] * x[i];

    return {
      silhouette: mean,
      clusters: K,
      structure: strength(mean),
      explained: Math.min(100, Math.max(0, 100 * (1 - best.inertia / spread))),
      inertia: best.inertia * back * back,
      rowsUsed: n,
      converged: best.converged,
      optimal: false,
      notes: notes.length ? clip(notes.join(' '), 1500) : null,
      summary: rank.map((c, g) => ({
        cluster: labels[g],
        size: size[c],
        share: (100 * size[c]) / n,
        silhouette: total[g] / size[c],
        typical: nameOf(closest[g]) ?? `Row ${rows[closest[g]] + 1}`,
      })),
      centers: {
        columns,
        labels,
        rows: rank.map((c) => cols.map((_, j) => stats[j].mean + at(c, j))),
      },
      profile: { columns, labels, rows: rank.map((c) => cols.map((_, j) => at(c, j) / sd[j])) },
      assignments,
      scores: mode === 'auto' ? scores : [],
      axes,
    };
  },
  checks: {
    'Every row is in one cluster': (o) =>
      sum(o.summary.map((s) => s.size)) === o.assignments.length &&
      o.summary.every((s) => s.size > 0),
    'Scores lie between −1 and 1': (o) =>
      o.assignments.every((a) => a.silhouette >= -1 - 1e-12 && a.silhouette <= 1 + 1e-12),
    'Automatic mode keeps the best score': (o) =>
      o.scores.every((s) => s.silhouette <= o.silhouette + 1e-9),
  },
  probes: [
    { data: noiseGrid(ROWS, COLS), mode: 'auto' },
    { data: noiseGrid(ROWS, COLS), k: MOST, starts: 30 },
    { data: noiseGrid(ROWS, 2), mode: 'auto', starts: 30 },
  ],
  examples: [
    {
      title: 'Customer segments',
      inputs: { data: customers },
      outputs: {
        axes: ['Component 1 (67% of variation)', 'Component 2 (29% of variation)'],
        silhouette: 0.7523609883,
        clusters: 3,
        structure: 'Strong',
        explained: 90.53004247,
        inertia: 10.22755413,
        rowsUsed: 36,
        converged: true,
        optimal: false,
        summary: [
          { cluster: 'Cluster 1', size: 14, silhouette: 0.7191699903 },
          { cluster: 'Cluster 2', size: 10, silhouette: 0.8957834463 },
          { cluster: 'Cluster 3', size: 12, silhouette: 0.6715651043 },
        ],
        centers: {
          columns: ['Orders', 'Basket', 'Tenure'],
          rows: [
            [12.92857143, 44.57142857, 2.821428571],
            [2.9, 29.9, 1.28],
            [3.833333333, 164.5833333, 5.841666667],
          ],
        },
        profile: {
          rows: [
            [1.197536579, -0.5848146251, -0.2910699436],
            [-0.8668661782, -0.8236236191, -1.066537769],
            [-0.6747375266, 1.368636745, 1.228363075],
          ],
        },
        assignments: [
          {
            row: 1,
            cluster: 2,
            distance: 0.2320562852,
            silhouette: 0.8604624641,
            x: -1.062854009,
            y: -1.111625629,
          },
          {
            row: 2,
            cluster: 2,
            distance: 0.1019000023,
            silhouette: 0.9095547826,
            x: -0.8687913965,
            y: -1.265523426,
          },
          {
            row: 3,
            cluster: 2,
            distance: 0.06380395652,
            silhouette: 0.9235255047,
            x: -0.9030848293,
            y: -1.257967364,
          },
          {
            row: 4,
            cluster: 3,
            distance: 1.129774662,
            silhouette: 0.4637498246,
            x: 1.184350691,
            y: -0.3920941381,
          },
          {
            row: 5,
            cluster: 1,
            distance: 0.4407740337,
            silhouette: 0.7518760347,
            x: -1.228477818,
            y: 1.265593684,
          },
          {
            row: 6,
            cluster: 1,
            distance: 0.4693466405,
            silhouette: 0.7502790747,
            x: -0.9787558509,
            y: 1.377204566,
          },
          {
            row: 7,
            cluster: 1,
            distance: 1.077143075,
            silhouette: 0.6264021899,
            x: -1.522483619,
            y: 1.777802728,
          },
          {
            row: 8,
            cluster: 1,
            distance: 0.4070978551,
            silhouette: 0.7122888132,
            x: -0.8069129522,
            y: 0.5878293843,
          },
          {
            row: 9,
            cluster: 1,
            distance: 0.6029481709,
            silhouette: 0.6953565674,
            x: -1.355234956,
            y: 1.161970016,
          },
          {
            row: 10,
            cluster: 2,
            distance: 0.2334601094,
            silhouette: 0.8792439896,
            x: -0.9185751231,
            y: -1.462165237,
          },
          {
            row: 11,
            cluster: 1,
            distance: 0.3007901791,
            silhouette: 0.7708349525,
            x: -0.8798543223,
            y: 1.032278112,
          },
          {
            row: 12,
            cluster: 2,
            distance: 0.2122973874,
            silhouette: 0.889403019,
            x: -0.8932822962,
            y: -1.498433793,
          },
          {
            row: 13,
            cluster: 2,
            distance: 0.05247075375,
            silhouette: 0.9207190993,
            x: -0.968546717,
            y: -1.283009614,
          },
          {
            row: 14,
            cluster: 3,
            distance: 0.9947856084,
            silhouette: 0.6815755334,
            x: 2.846858043,
            y: 0.3334843845,
          },
          {
            row: 15,
            cluster: 3,
            distance: 0.7055690281,
            silhouette: 0.7229374108,
            x: 2.266327332,
            y: 0.2859922486,
          },
          {
            row: 16,
            cluster: 2,
            distance: 0.2688583234,
            silhouette: 0.8464029828,
            x: -1.082938539,
            y: -1.142281032,
          },
          {
            row: 17,
            cluster: 1,
            distance: 0.4435260605,
            silhouette: 0.6988459333,
            x: -0.8744581584,
            y: 0.5895567181,
          },
          {
            row: 18,
            cluster: 3,
            distance: 0.4794525664,
            silhouette: 0.7393335167,
            x: 2.139944521,
            y: 0.03319296031,
          },
          {
            row: 19,
            cluster: 3,
            distance: 0.8853411716,
            silhouette: 0.5039739438,
            x: 1.214905086,
            y: -0.4661143359,
          },
          {
            row: 20,
            cluster: 3,
            distance: 0.6379669071,
            silhouette: 0.6870216925,
            x: 1.800269766,
            y: -0.3363705388,
          },
          {
            row: 21,
            cluster: 2,
            distance: 0.1167472613,
            silhouette: 0.9095027351,
            x: -0.8930425641,
            y: -1.242639662,
          },
          {
            row: 22,
            cluster: 3,
            distance: 0.4414816723,
            silhouette: 0.720139579,
            x: 1.869336096,
            y: 0.1601055981,
          },
          {
            row: 23,
            cluster: 1,
            distance: 0.1149781878,
            silhouette: 0.7970324635,
            x: -1.063072742,
            y: 0.9323246874,
          },
          {
            row: 24,
            cluster: 1,
            distance: 0.5110313863,
            silhouette: 0.6837646513,
            x: -0.5894010992,
            y: 0.6802267456,
          },
          {
            row: 25,
            cluster: 1,
            distance: 0.6575186881,
            silhouette: 0.5046193192,
            x: -0.970286574,
            y: 0.262737232,
          },
          {
            row: 26,
            cluster: 3,
            distance: 0.4426052579,
            silhouette: 0.7535200915,
            x: 2.160696383,
            y: 0.1996391922,
          },
          {
            row: 27,
            cluster: 1,
            distance: 0.3013028384,
            silhouette: 0.7550735026,
            x: -0.7259607707,
            y: 0.8170695077,
          },
          {
            row: 28,
            cluster: 3,
            distance: 1.017510515,
            silhouette: 0.6564630505,
            x: 2.27220296,
            y: 0.3548591178,
          },
          {
            row: 29,
            cluster: 1,
            distance: 0.2399282395,
            silhouette: 0.7694622567,
            x: -1.012059489,
            y: 0.7397842721,
          },
          {
            row: 30,
            cluster: 2,
            distance: 0.06624861863,
            silhouette: 0.9227349784,
            x: -0.8920009048,
            y: -1.256024454,
          },
          {
            row: 31,
            cluster: 3,
            distance: 0.7585080696,
            silhouette: 0.6954896963,
            x: 2.06785835,
            y: 0.2376350824,
          },
          {
            row: 32,
            cluster: 2,
            distance: 0.1926448459,
            silhouette: 0.8962849077,
            x: -0.8721561065,
            y: -1.481163182,
          },
          {
            row: 33,
            cluster: 1,
            distance: 0.1085068471,
            silhouette: 0.7944627044,
            x: -1.095282857,
            y: 0.9131111664,
          },
          {
            row: 34,
            cluster: 3,
            distance: 0.600713825,
            silhouette: 0.6791792828,
            x: 1.678346597,
            y: -0.3577425453,
          },
          {
            row: 35,
            cluster: 3,
            distance: 0.271778881,
            silhouette: 0.7553976295,
            x: 1.998604153,
            y: 0.1169563794,
          },
          {
            row: 36,
            cluster: 1,
            distance: 0.225164205,
            silhouette: 0.7580814006,
            x: -1.042186285,
            y: 0.6938011673,
          },
        ],
      },
    },
    {
      title: 'Letting the data choose',
      inputs: { data: customers, mode: 'auto' },
      outputs: {
        scores: [
          { k: 2, silhouette: 0.6086826215, inertia: 38.92836395 },
          { k: 3, silhouette: 0.7523609883, inertia: 10.22755413 },
          { k: 4, silhouette: 0.6854086671, inertia: 6.328749959 },
          { k: 5, silhouette: 0.6028641872, inertia: 4.264197447 },
          { k: 6, silhouette: 0.597508111, inertia: 3.045828956 },
        ],
        axes: ['Component 1 (67% of variation)', 'Component 2 (29% of variation)'],
        silhouette: 0.7523609883,
        clusters: 3,
        structure: 'Strong',
        explained: 90.53004247,
        inertia: 10.22755413,
        rowsUsed: 36,
        converged: true,
        optimal: false,
        summary: [
          { cluster: 'Cluster 1', size: 14, silhouette: 0.7191699903 },
          { cluster: 'Cluster 2', size: 10, silhouette: 0.8957834463 },
          { cluster: 'Cluster 3', size: 12, silhouette: 0.6715651043 },
        ],
        centers: {
          columns: ['Orders', 'Basket', 'Tenure'],
          rows: [
            [12.92857143, 44.57142857, 2.821428571],
            [2.9, 29.9, 1.28],
            [3.833333333, 164.5833333, 5.841666667],
          ],
        },
        profile: {
          rows: [
            [1.197536579, -0.5848146251, -0.2910699436],
            [-0.8668661782, -0.8236236191, -1.066537769],
            [-0.6747375266, 1.368636745, 1.228363075],
          ],
        },
      },
    },
    {
      title: 'Towns by rent and commute',
      inputs: { data: towns, k: 3, standardize: false },
      outputs: {
        silhouette: 0.8814293011,
        clusters: 3,
        structure: 'Strong',
        explained: 99.06978964,
        inertia: 26947.08333,
        rowsUsed: 12,
        converged: true,
        optimal: false,
        summary: [
          { cluster: 'Cluster 1', size: 5, silhouette: 0.8992806866 },
          { cluster: 'Cluster 2', size: 4, silhouette: 0.8715231061 },
          { cluster: 'Cluster 3', size: 3, silhouette: 0.8648852519 },
        ],
        centers: {
          columns: ['Rent', 'Commute'],
          rows: [
            [822.0, 50.0],
            [1442.5, 25.75],
            [2043.333333, 14.66666667],
          ],
        },
        profile: {
          rows: [
            [-1.042907502, 1.109654161],
            [0.220595469, -0.4810323457],
            [1.444051878, -1.208047141],
          ],
        },
        assignments: [
          {
            row: 1,
            cluster: 1,
            distance: 2.828427125,
            silhouette: 0.9233359353,
            x: 820.0,
            y: 52.0,
          },
          { row: 2, cluster: 2, distance: 7.7014609, silhouette: 0.9041444895, x: 1450.0, y: 24.0 },
          {
            row: 3,
            cluster: 1,
            distance: 62.03224968,
            silhouette: 0.8863221755,
            x: 760.0,
            y: 48.0,
          },
          {
            row: 4,
            cluster: 3,
            distance: 56.6705881,
            silhouette: 0.8706631131,
            x: 2100.0,
            y: 14.0,
          },
          {
            row: 5,
            cluster: 2,
            distance: 52.54819217,
            silhouette: 0.8766103967,
            x: 1390.0,
            y: 28.0,
          },
          {
            row: 6,
            cluster: 1,
            distance: 58.21511831,
            silhouette: 0.8706426668,
            x: 880.0,
            y: 55.0,
          },
          {
            row: 7,
            cluster: 3,
            distance: 63.42099197,
            silhouette: 0.8229760289,
            x: 1980.0,
            y: 18.0,
          },
          {
            row: 8,
            cluster: 2,
            distance: 77.64542807,
            silhouette: 0.8021689546,
            x: 1520.0,
            y: 21.0,
          },
          {
            row: 9,
            cluster: 1,
            distance: 32.38826948,
            silhouette: 0.9150996256,
            x: 790.0,
            y: 45.0,
          },
          {
            row: 10,
            cluster: 3,
            distance: 7.180219743,
            silhouette: 0.9010166139,
            x: 2050.0,
            y: 12.0,
          },
          {
            row: 11,
            cluster: 2,
            distance: 32.77670667,
            silhouette: 0.9031685836,
            x: 1410.0,
            y: 30.0,
          },
          { row: 12, cluster: 1, distance: 38.0, silhouette: 0.9010030298, x: 860.0, y: 50.0 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { data: sheet('a,b\n1,2\n1,2\n1,2') }, message: 'same' },
    { inputs: { data: sheet('a\n1\n2\n9'), k: 3 }, message: 'at most 2' },
  ],
});

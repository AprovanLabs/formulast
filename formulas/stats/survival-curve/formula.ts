import { check, defineFormula, f, formatNumber, type Grid, refuse } from 'formulast';
import { chi2Sf, normIsf } from 'formulast/lib/stats';
import {
  BIG,
  type Cell,
  clip,
  confidenceField,
  maybe,
  order,
  out,
  readValue,
  sheet,
} from '../_shared/w3-stats-data';
import { area, kaplanMeier, logRank, type Obs, type Point, reaches, readAt } from './km';

const ROWS = 800;
const GROUPS = 8;

const pumps = sheet(`
Months,Failed,Supplier
5,1,Acme
6,1,Acme
6,1,Acme
7,1,Acme
8,1,Acme
8,1,Acme
8,0,Acme
8,0,Acme
9,1,Acme
11,1,Acme
12,1,Acme
14,0,Acme
15,1,Acme
15,1,Acme
16,1,Acme
17,1,Acme
17,1,Acme
20,0,Acme
23,0,Acme
32,1,Acme
1,1,Bolt
3,1,Bolt
6,1,Bolt
8,0,Bolt
9,0,Bolt
10,1,Bolt
12,0,Bolt
14,0,Bolt
14,0,Bolt
16,0,Bolt
16,1,Bolt
17,0,Bolt
20,1,Bolt
20,0,Bolt
21,0,Bolt
22,1,Bolt
25,1,Bolt
28,0,Bolt
32,0,Bolt
34,0,Bolt
`);

const plans = sheet(`
Weeks,Cancelled,Plan,Count
2,1,Monthly,9
4,1,Monthly,7
8,0,Monthly,4
12,1,Monthly,6
20,1,Monthly,5
26,0,Monthly,19
6,1,Yearly,3
13,0,Yearly,5
18,1,Yearly,4
26,0,Yearly,38
`);

const bulbs = sheet(`
Hours,Failed
410,yes
520,yes
600,no
640,yes
700,yes
760,yes
800,no
880,yes
950,yes
1000,no
1120,yes
1250,yes
`);

const YES = new Set(['yes', 'y', 'true', 't', 'event', 'failed', 'fail', 'dead', 'churned']);
const NO = new Set(['no', 'n', 'false', 'f', 'censored', 'censor', 'alive', 'active', 'running']);
const COUNTS = /^(count|counts|n|freq|frequency)$/i;

function eventOf(c: Cell, i: number, name: string): boolean {
  const v = readValue(c, i, name, 'data');
  if (v === 1 || v === 0) return v === 1;
  if (typeof v === 'string') {
    const w = v.toLowerCase();
    if (YES.has(w)) return true;
    if (NO.has(w)) return false;
  }
  refuse(`Row ${i + 1} of “${clip(name)}” needs 1 for an event or 0 for censored.`, 'data');
}

const pct = (v: number | null) => (v === null ? null : v * 100);
const share = (label: string, help?: string) => f.percent({ label, help, decimals: 1 });
const maybeShare = (label: string) => f.optional(share(label));

/** A round time near the middle of follow-up. */
function midway(end: number) {
  if (end <= 0) return 0;
  const mag = 10 ** Math.floor(Math.log10(end / 2));
  return Number((Math.round(end / 2 / mag) * mag).toPrecision(6));
}

/** Past the end of follow-up a curve is unknown unless it reached zero. */
const knownAt = (pts: Point[], t: number) => {
  const end = pts[pts.length - 1];
  return t <= end.t || end.s === 0;
};

const summarize = (pts: Point[], tau: number, at: number) => {
  const { last, atRisk } = readAt(pts, at);
  const known = knownAt(pts, at);
  const p = last ?? { s: 1, lo: 1, hi: 1 };
  return {
    subjects: pts[0].atRisk,
    events: pts.reduce((t, q) => t + q.events, 0),
    median: reaches(pts, 0.5, (q) => q.s),
    medianLow: reaches(pts, 0.5, (q) => q.lo),
    medianHigh: reaches(pts, 0.5, (q) => q.hi),
    mean: area(pts, tau),
    survivalAt: known ? pct(p.s) : null,
    lowAt: known ? pct(p.lo) : null,
    highAt: known ? pct(p.hi) : null,
    atRisk,
  };
};

const probe = (): Grid => ({
  columns: ['t', 'e', 'g'],
  rows: Array.from({ length: ROWS }, (_, i) => [
    ((i * 7919) % 10007) / 7,
    i % 3 ? 1 : 0,
    `G${i % GROUPS}`,
  ]),
});

export default defineFormula({
  title: 'Survival curve',
  summary: 'Estimates how long things last from time-to-event data, including unfinished cases.',
  about:
    'The Kaplan–Meier curve shows the share still going at each time: machines before failure, subscribers before cancelling. A censored case left observation without the event and counts as at risk up to that time; events at the same time come first. The median is the first time the curve is at or below 50%, and stays empty when it never gets there. Bands are pointwise intervals from Greenwood’s formula, by default on the log(−log) scale, and end when a curve hits zero. The median’s interval is where the bands cross 50%. The restricted mean is the area under the curve up to a common horizon, by default the earliest end of follow-up among groups. It can’t pass the end of a curve still above zero. The log-rank test asks whether groups differ and works best when curves don’t cross. Censoring is assumed unrelated to the risk of the event.',
  tags: [
    'kaplan meier',
    'survival analysis',
    'time to event',
    'censored data',
    'log-rank test',
    'median survival',
    'retention curve',
    'time to failure',
    'how long do customers stay',
    'when will half have failed',
  ],
  equation:
    'S(t) = Π (1 − dᵢ ÷ nᵢ) for tᵢ ≤ t\nV(t) = Σ dᵢ ÷ (nᵢ (nᵢ − dᵢ))\nlog(−log) band: S^exp(±z √V ÷ |ln S|)\nRMST = ∫₀^τ S(t) dt\nlog-rank χ² = (O − E)′ V⁻¹ (O − E)',
  sources: [
    {
      title:
        'E. L. Kaplan and P. Meier, Nonparametric estimation from incomplete observations (1958)',
      url: 'https://doi.org/10.1080/01621459.1958.10501452',
    },
    {
      title: 'N. Mantel, Evaluation of survival data and two new rank order statistics (1966)',
      url: 'https://pubmed.ncbi.nlm.nih.gov/5910392/',
    },
    {
      title:
        'R. Brookmeyer and J. Crowley, A confidence interval for the median survival time (1982)',
      url: 'https://doi.org/10.2307/2530286',
    },
  ],
  inputs: {
    data: f.grid({
      label: 'Observations',
      help: 'Columns in order: time, event (1 if it happened, 0 if censored), then optionally a group and a count of identical cases. A third and last column named count, n, or frequency is read as counts.',
      min: 1,
      max: ROWS,
      minColumns: 2,
      maxColumns: 4,
    }),
    at: f.optional(
      f.number({
        label: 'Read survival at time',
        help: 'Blank reads near the middle of follow-up. You can also drag the marker on the chart.',
        min: 0,
        max: BIG,
      }),
    ),
    third: f.choice({
      label: 'Third of three columns holds',
      help: 'Automatic reads counts only when the header is count, n, or frequency.',
      default: 'auto',
      advanced: true,
      options: {
        auto: 'Detect automatically',
        group: 'Groups',
        count: 'Counts of identical cases',
      },
    }),
    bands: f.boolean({ label: 'Show confidence bands', default: true }),
    interval: f.choice({
      label: 'Interval method',
      default: 'loglog',
      advanced: true,
      options: { loglog: 'Log(−log)', log: 'Log', plain: 'Plain' },
    }),
    level: confidenceField(),
    horizon: f.optional(
      f.number({
        label: 'Horizon for the restricted mean',
        help: 'Blank uses the earliest end of follow-up among the groups. It can’t pass the end of a curve still above zero.',
        min: 0,
        max: BIG,
        advanced: true,
      }),
    ),
  },
  outputs: {
    medianSurvival: maybe('Median survival, all cases'),
    medianStatus: f.optional(f.text({ label: 'Median survival, all cases' })),
    medianLow: maybe('Median interval, lower'),
    medianHigh: maybe('Median interval, upper'),
    logRankP: maybe(
      'Log-rank p-value',
      'Chance of differences at least this large if all groups shared one curve.',
    ),
    logRankChi2: maybe('Log-rank χ²'),
    survivalAt: maybeShare('Survival at the chosen time'),
    readTime: out('Chosen time'),
    restrictedMean: out('Restricted mean survival'),
    restrictedTo: out('Restricted mean horizon'),
    subjects: f.integer({ label: 'Cases' }),
    events: f.integer({ label: 'Events' }),
    notes: f.optional(f.text({ label: 'Notes' })),
    groups: f.table({
      label: 'Groups',
      columns: {
        group: f.text({ label: 'Group' }),
        subjects: f.integer({ label: 'Cases' }),
        events: f.integer({ label: 'Events' }),
        median: maybe('Median'),
        medianLow: maybe('Median lower'),
        medianHigh: maybe('Median upper'),
        mean: out('Restricted mean'),
        survivalAt: maybeShare('At chosen time'),
        lowAt: maybeShare('Lower'),
        highAt: maybeShare('Upper'),
        atRisk: f.integer({ label: 'At risk' }),
      },
    }),
    curve: f.table({
      label: 'Life table',
      max: ROWS,
      columns: {
        group: f.text({ label: 'Group' }),
        time: out('Time'),
        atRisk: f.integer({ label: 'At risk' }),
        events: f.integer({ label: 'Events' }),
        censored: f.integer({ label: 'Censored' }),
        survival: share('Survival'),
        stdError: maybeShare('Std. error'),
        low: maybeShare('Lower'),
        high: maybeShare('Upper'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    title: 'Survival curve',
    x: 'time',
    y: ['survival'],
    group: 'group',
    curve: 'step',
    yRange: [0, 100],
  },
  compute: ({ data, at, third, interval, level, horizon }) => {
    const head = data.columns.map((c, j) => c.trim() || `Column ${j + 1}`);
    let gi = head.length > 2 ? 2 : -1;
    let wi = head.length > 3 ? 3 : -1;
    let notes: string | null = null;
    if (head.length === 3) {
      const guess = third === 'auto' && COUNTS.test(head[2]);
      if (third === 'count' || guess) [gi, wi] = [-1, 2];
      if (guess)
        notes = `Read “${clip(head[2])}” as counts of identical cases. Change the third-column setting to use it as groups.`;
    }

    const index = new Map<string, number>();
    const obs: Obs[] = [];
    let named = false;
    data.rows.forEach((r, i) => {
      if (r.every((c) => c === null || (typeof c === 'string' && !c.trim()))) return;
      const t = readValue(r[0], i, head[0], 'data');
      check(
        typeof t === 'number',
        `Row ${i + 1} of “${clip(head[0])}” needs a time as a number.`,
        'data',
      );
      check(t >= 0, `Row ${i + 1} has a negative time.`, 'data');
      const event = eventOf(r[1], i, head[1]);
      let w = 1;
      if (wi >= 0) {
        const c = readValue(r[wi], i, head[wi], 'data');
        check(
          typeof c === 'number' && Number.isInteger(c) && c >= 1 && c <= 1e6,
          `Row ${i + 1} of “${clip(head[wi])}” needs a whole count from 1 to 1,000,000.`,
          'data',
        );
        w = c;
      }
      const raw = gi >= 0 && r[gi] !== null ? String(r[gi]).trim() : '';
      if (raw) named = true;
      const name = clip(raw, 60);
      let g = index.get(name);
      if (g === undefined) {
        g = index.size;
        check(g < GROUPS + 1, `Compare at most ${GROUPS} groups.`, 'data');
        index.set(name, g);
      }
      obs.push({ t, event, w, g });
    });
    check(obs.length, 'Enter at least one observation.', 'data');
    check(index.size <= GROUPS, `Compare at most ${GROUPS} groups.`, 'data');
    const names = [...index.keys()].map((s) => s || (named ? '(blank)' : 'All'));
    if (named && index.has('') && index.has('(blank)'))
      refuse('Fill in the blank group cells.', 'data');

    const sorted = order(obs.map((o) => o.t)).map((i) => obs[i]);
    const z = normIsf((1 - level / 100) / 2);
    const parts: Obs[][] = names.map(() => []);
    for (const o of sorted) parts[o.g].push(o);
    const curves = parts.map((p) => kaplanMeier(p, z, interval));
    const all = curves.length === 1 ? curves[0] : kaplanMeier(sorted, z, interval);
    const end = sorted[sorted.length - 1].t;
    const tau = horizon ?? Math.min(...curves.map((c) => c[c.length - 1].t));
    let limit = -1;
    const stop = (g: number) => curves[g][curves[g].length - 1].t;
    curves.forEach((c, g) => {
      if (!knownAt(c, tau) && (limit < 0 || stop(g) < stop(limit))) limit = g;
    });
    check(
      limit < 0,
      limit < 0
        ? ''
        : `Follow-up${curves.length > 1 ? ` for “${clip(names[limit])}”` : ''} ends at ${formatNumber(stop(limit))} with cases still going. Use a horizon of at most ${formatNumber(stop(limit))}.`,
      'horizon',
    );
    const time = at ?? midway(end);
    const whole = summarize(all, tau, time);
    const chi = curves.length > 1 ? logRank(sorted, curves.length) : null;

    return {
      medianSurvival: whole.median,
      medianStatus: whole.median === null ? 'Not reached' : null,
      medianLow: whole.medianLow,
      medianHigh: whole.medianHigh,
      logRankP: chi === null ? null : chi2Sf(chi, curves.length - 1),
      logRankChi2: chi,
      survivalAt: whole.survivalAt,
      readTime: time,
      restrictedMean: whole.mean,
      restrictedTo: tau,
      subjects: whole.subjects,
      events: whole.events,
      notes,
      groups: curves.map((c, g) => ({ group: names[g], ...summarize(c, tau, time) })),
      curve: curves.flatMap((c, g) =>
        c.map((p) => ({
          group: names[g],
          time: p.t,
          atRisk: p.atRisk,
          events: p.events,
          censored: p.censored,
          survival: p.s * 100,
          stdError: pct(p.se),
          low: pct(p.lo),
          high: pct(p.hi),
        })),
      ),
    };
  },
  checks: {
    'Curves never rise': (o) =>
      o.curve.every((p, i) => {
        const q = o.curve[i - 1];
        return (
          !q ||
          q.group !== p.group ||
          (p.survival <= q.survival && p.atRisk === q.atRisk - q.events - q.censored)
        );
      }),
    'Bands contain the curve': (o) =>
      o.curve.every(
        (p) => p.low === null || (p.low <= p.survival + 1e-9 && p.survival <= p.high! + 1e-9),
      ),
    'Groups add up': (o) =>
      o.groups.reduce((t, g) => t + g.events, 0) === o.events &&
      o.groups.reduce((t, g) => t + g.subjects, 0) === o.subjects,
  },
  probes: [{ data: probe() }],
  examples: [
    {
      title: 'Pump failures by supplier',
      inputs: { data: pumps, at: 12 },
      outputs: {
        medianSurvival: 17.0,
        medianLow: 12.0,
        medianHigh: 25.0,
        survivalAt: 66.1092033,
        readTime: 12,
        restrictedMean: 18.63073224,
        restrictedTo: 32.0,
        subjects: 40,
        events: 23,
        logRankP: 0.01887722844,
        logRankChi2: 5.512853146,
        groups: [
          {
            group: 'Acme',
            subjects: 20,
            events: 15,
            median: 15.0,
            medianLow: 8.0,
            medianHigh: 17.0,
            mean: 15.41666667,
            survivalAt: 52.5,
            lowAt: 28.21826085,
            highAt: 72.02434175,
            atRisk: 10,
          },
          {
            group: 'Bolt',
            subjects: 20,
            events: 8,
            median: 25.0,
            medianLow: 16.0,
            medianHigh: null,
            mean: 22.0719697,
            survivalAt: 79.33333333,
            lowAt: 53.73866776,
            highAt: 91.73157614,
            atRisk: 14,
          },
        ],
      },
    },
    {
      title: 'Cancellations, median not reached',
      inputs: { data: plans, at: 20 },
      outputs: {
        medianSurvival: null,
        medianLow: null,
        medianHigh: null,
        survivalAt: 64.50354191,
        readTime: 20,
        restrictedMean: 20.11474616,
        restrictedTo: 26.0,
        subjects: 100,
        events: 34,
        medianStatus: 'Not reached',
        logRankP: 7.979951061e-6,
        logRankChi2: 19.94266496,
        groups: [
          {
            group: 'Monthly',
            subjects: 50,
            events: 27,
            median: 20.0,
            medianLow: 12.0,
            medianHigh: null,
            mean: 16.016,
            survivalAt: 43.06666667,
            lowAt: 28.66487062,
            highAt: 56.66765895,
            atRisk: 24,
          },
          {
            group: 'Yearly',
            subjects: 50,
            events: 7,
            median: null,
            medianLow: null,
            medianHigh: null,
            mean: 24.08380952,
            survivalAt: 85.04761905,
            lowAt: 71.11148093,
            highAt: 92.59449154,
            atRisk: 38,
          },
        ],
        curve: [
          {
            group: 'Monthly',
            time: 2.0,
            atRisk: 50,
            events: 9,
            censored: 0,
            survival: 82.0,
            stdError: 5.433231083,
            low: 68.26214218,
            high: 90.19950375,
          },
          {
            group: 'Monthly',
            time: 4.0,
            atRisk: 41,
            events: 7,
            censored: 0,
            survival: 68.0,
            stdError: 6.596969001,
            low: 53.18277934,
            high: 79.0135019,
          },
          {
            group: 'Monthly',
            time: 8.0,
            atRisk: 34,
            events: 0,
            censored: 4,
            survival: 68.0,
            stdError: 6.596969001,
            low: 53.18277934,
            high: 79.0135019,
          },
          {
            group: 'Monthly',
            time: 12.0,
            atRisk: 30,
            events: 6,
            censored: 0,
            survival: 54.4,
            stdError: 7.2466636,
            low: 39.26570469,
            high: 67.26780703,
          },
          {
            group: 'Monthly',
            time: 20.0,
            atRisk: 24,
            events: 5,
            censored: 0,
            survival: 43.06666667,
            stdError: 7.297228292,
            low: 28.66487062,
            high: 56.66765895,
          },
          {
            group: 'Monthly',
            time: 26.0,
            atRisk: 19,
            events: 0,
            censored: 19,
            survival: 43.06666667,
            stdError: 7.297228292,
            low: 28.66487062,
            high: 56.66765895,
          },
          {
            group: 'Yearly',
            time: 6.0,
            atRisk: 50,
            events: 3,
            censored: 0,
            survival: 94.0,
            stdError: 3.358571125,
            low: 82.54029296,
            high: 98.0245194,
          },
          {
            group: 'Yearly',
            time: 13.0,
            atRisk: 47,
            events: 0,
            censored: 5,
            survival: 94.0,
            stdError: 3.358571125,
            low: 82.54029296,
            high: 98.0245194,
          },
          {
            group: 'Yearly',
            time: 18.0,
            atRisk: 42,
            events: 4,
            censored: 0,
            survival: 85.04761905,
            stdError: 5.230851309,
            low: 71.11148093,
            high: 92.59449154,
          },
          {
            group: 'Yearly',
            time: 26.0,
            atRisk: 38,
            events: 0,
            censored: 38,
            survival: 85.04761905,
            stdError: 5.230851309,
            low: 71.11148093,
            high: 92.59449154,
          },
        ],
      },
    },
    {
      title: 'One batch of bulbs',
      inputs: { data: bulbs, interval: 'log', level: 90, horizon: 1000 },
      outputs: {
        medianSurvival: 880.0,
        medianLow: 700.0,
        medianHigh: 1250.0,
        survivalAt: 83.33333333,
        readTime: 600,
        restrictedMean: 808.6111111,
        restrictedTo: 1000,
        subjects: 12,
        events: 9,
        groups: [
          {
            group: 'All',
            subjects: 12,
            events: 9,
            median: 880.0,
            medianLow: 700.0,
            medianHigh: 1250.0,
            mean: 808.6111111,
            survivalAt: 83.33333333,
            lowAt: 67.390155,
            highAt: 100.0,
            atRisk: 10,
          },
        ],
        curve: [
          {
            group: 'All',
            time: 410.0,
            atRisk: 12,
            events: 1,
            censored: 0,
            survival: 91.66666667,
            stdError: 7.978559231,
            low: 79.43925783,
            high: 100.0,
          },
          {
            group: 'All',
            time: 520.0,
            atRisk: 11,
            events: 1,
            censored: 0,
            survival: 83.33333333,
            stdError: 10.75828707,
            low: 67.390155,
            high: 100.0,
          },
          {
            group: 'All',
            time: 600.0,
            atRisk: 10,
            events: 0,
            censored: 1,
            survival: 83.33333333,
            stdError: 10.75828707,
            low: 67.390155,
            high: 100.0,
          },
          {
            group: 'All',
            time: 640.0,
            atRisk: 9,
            events: 1,
            censored: 0,
            survival: 74.07407407,
            stdError: 12.94825738,
            low: 55.56440253,
            high: 98.74970665,
          },
          {
            group: 'All',
            time: 700.0,
            atRisk: 8,
            events: 1,
            censored: 0,
            survival: 64.81481481,
            stdError: 14.26112969,
            low: 45.13323692,
            high: 93.0790811,
          },
          {
            group: 'All',
            time: 760.0,
            atRisk: 7,
            events: 1,
            censored: 0,
            survival: 55.55555556,
            stdError: 14.93010694,
            low: 35.70684443,
            high: 86.43776291,
          },
          {
            group: 'All',
            time: 800.0,
            atRisk: 6,
            events: 0,
            censored: 1,
            survival: 55.55555556,
            stdError: 14.93010694,
            low: 35.70684443,
            high: 86.43776291,
          },
          {
            group: 'All',
            time: 880.0,
            atRisk: 5,
            events: 1,
            censored: 0,
            survival: 44.44444444,
            stdError: 15.53790886,
            low: 25.00796291,
            high: 78.98718697,
          },
          {
            group: 'All',
            time: 950.0,
            atRisk: 4,
            events: 1,
            censored: 0,
            survival: 33.33333333,
            stdError: 15.11274501,
            low: 15.81265066,
            high: 70.26722688,
          },
          {
            group: 'All',
            time: 1000.0,
            atRisk: 3,
            events: 0,
            censored: 1,
            survival: 33.33333333,
            stdError: 15.11274501,
            low: 15.81265066,
            high: 70.26722688,
          },
          {
            group: 'All',
            time: 1120.0,
            atRisk: 2,
            events: 1,
            censored: 0,
            survival: 16.66666667,
            stdError: 13.99955908,
            low: 4.186132118,
            high: 66.35666767,
          },
          {
            group: 'All',
            time: 1250.0,
            atRisk: 1,
            events: 1,
            censored: 0,
            survival: 0.0,
            stdError: null,
            low: null,
            high: null,
          },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { data: sheet('t,e\n3,2') }, message: '1 for an event' },
    { inputs: { data: sheet('t,e\n-3,1') }, message: 'negative' },
  ],
});

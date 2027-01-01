import { check, defineFormula, f, sum } from 'formulast';
import { num, PRESTON, pct, text } from '../_shared/fields';

const P = [310, 320, 330, 340, 350, 345, 335, 320, 310, 300, 290, 270, 240, 200, 160, 120, 80, 60];
const S = [
  99.8, 99.9, 99.9, 99.8, 99.8, 99.7, 99.6, 99.4, 99, 98.4, 97.5, 96, 93.5, 89.5, 83, 73, 58, 45,
];
const F = [0, 0, 0, 15, 60, 100, 100, 50, 10];
const WOMEN = P.map((people, i) => ({ people, survival: S[i], fertility: F[i] ?? 0 }));
const SMALL = [
  [1000, 95, 0],
  [900, 90, 80],
  [800, 70, 40],
  [600, 40, 0],
].map(([people, survival, fertility]) => ({ people, survival, fertility }));

export default defineFormula({
  title: 'Cohort projection',
  summary:
    'Projects a population forward by age group using survival, fertility, and migration rates.',
  about:
    'The cohort component method ages each group into the next one per period, so periods are as long as the age groups are wide. Survival is the percentage of a group alive one period later; for the open-ended last group it is the share remaining there. Births apply each fertility rate to the group’s average size over the period. For a projection of women, count only female births, about 48.8%. For both sexes combined, enter births per 1,000 people of both sexes and count 100%. Net migration joins each group at the end of the period, after births are counted. Rates stay constant throughout. The shares under 15 and 65 and over are shown only when the last group starts at or above that age.',
  tags: [
    'cohort component method',
    'population projection',
    'leslie matrix',
    'population forecast',
    'age structure projection',
    'what will the population be',
    'future population',
    'demography',
  ],
  equation:
    'P′ᵢ₊₁ = Pᵢ × Sᵢ\nP′ₖ = Pₖ₋₁ × Sₖ₋₁ + Pₖ × Sₖ\nB = n Σ Fᵢ (Pᵢ + P′ᵢ) ÷ 2 × share counted\nP′₀ = B × S_birth',
  sources: [PRESTON],
  inputs: {
    groups: f.table({
      label: 'Age groups, youngest first',
      help: 'Equal widths starting at age 0. The last group is open-ended.',
      min: 2,
      max: 100,
      columns: {
        people: f.number({ label: 'Population', min: 0, max: 1e11 }),
        survival: f.percent({ label: 'Survival', min: 0, max: 100 }),
        fertility: f.number({ label: 'Births per 1,000 a year', min: 0, max: 1000, default: 0 }),
        migration: f.number({
          label: 'Net migrants per period',
          min: -1e10,
          max: 1e10,
          default: 0,
        }),
      },
    }),
    width: f.integer({
      label: 'Width of each age group',
      unit: 'years',
      min: 1,
      max: 30,
      default: 5,
    }),
    periods: f.integer({ label: 'Periods to project', min: 1, max: 100, default: 6 }),
    newborn: f.percent({
      label: 'Survival of births to period end',
      min: 0,
      max: 100,
      default: 100,
    }),
    share: f.percent({
      label: 'Share of births counted',
      help: 'About 48.8% when projecting women only.',
      min: 0,
      max: 100,
      default: 100,
    }),
    scale: f.percent({
      label: 'Fertility relative to the table',
      min: 0,
      max: 500,
      default: 100,
      advanced: true,
    }),
    start: f.integer({ label: 'Start year', min: 1800, max: 2200, default: 2025, advanced: true }),
  },
  outputs: {
    final: num('Projected population', 0),
    initial: num('Starting population', 0),
    change: pct('Total change'),
    growth: pct('Average annual growth', 2),
    tfr: num(
      'Births per person over a lifetime',
      2,
      'Sum of the fertility rates times the group width, before the share counted.',
    ),
    horizon: text('Years shown'),
    timeline: f.table({
      label: 'Over time',
      columns: {
        year: f.integer({ label: 'Year' }),
        total: num('Population', 0),
        births: f.optional(num('Births in period', 0)),
        young: f.optional(pct('Under 15')),
        old: f.optional(pct('65 and over')),
      },
    }),
    ages: f.table({
      label: 'By age group',
      columns: {
        age: text('Age'),
        begin: num('Start', 0),
        middle: f.optional(num('Midpoint', 0)),
        end: num('End', 0),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'timeline',
    x: 'year',
    y: ['total'],
    title: 'Projected population',
    scale: 'fit',
  },
  compute: (i) => {
    const g = i.groups;
    const k = g.length;
    const n = i.width;
    const initial = sum(g.map((r) => r.people));
    check(initial > 0, 'Enter a starting population.', 'groups');
    const fert = g.map((r) => (r.fertility / 1000) * (i.scale / 100) * n);
    // Share of each group falling below 15 or at 65 and over.
    const part = (j: number, lo: number, hi: number) => {
      const a = j * n;
      if (j === k - 1) return a >= lo && a < hi ? 1 : 0;
      return Math.max(0, Math.min(hi, a + n) - Math.max(lo, a)) / n;
    };
    // Shares are unknown when the open-ended group straddles the cutoff.
    const last = (k - 1) * n;
    const wy = last >= 15 ? g.map((_, j) => part(j, 0, 15)) : null;
    const wo = last >= 65 ? g.map((_, j) => part(j, 65, 1e9)) : null;
    const point = (t: number, p: number[], births: number | null) => {
      const total = sum(p);
      const of = (w: number[] | null) =>
        w && total > 0 ? (sum(p.map((v, j) => v * w[j])) / total) * 100 : null;
      return { year: i.start + t * n, total, births, young: of(wy), old: of(wo) };
    };
    const first = g.map((r) => r.people);
    let p = first;
    let mid = first;
    const half = Math.floor(i.periods / 2);
    const timeline = [point(0, p, null)];
    for (let t = 1; t <= i.periods; t++) {
      const q = new Array<number>(k).fill(0);
      for (let j = 0; j < k; j++) q[Math.min(j + 1, k - 1)] += (p[j] * g[j].survival) / 100;
      let b = 0;
      for (let j = 0; j < k; j++) b += (fert[j] * (p[j] + q[j])) / 2;
      b *= i.share / 100;
      q[0] = (b * i.newborn) / 100;
      for (let j = 0; j < k; j++) q[j] = Math.max(0, q[j] + g[j].migration);
      p = q;
      if (t === half) mid = p;
      const row = point(t, p, b);
      check(
        row.total < 1e15,
        'The population grows beyond any plausible size. Check the rates.',
        'groups',
      );
      timeline.push(row);
    }
    const final = sum(p);
    const span = i.periods * n;
    const end = i.start + span;
    return {
      final,
      initial,
      change: (final / initial - 1) * 100,
      growth: final > 0 ? ((final / initial) ** (1 / span) - 1) * 100 : -100,
      tfr: sum(fert),
      horizon: half > 0 ? `${i.start}, ${i.start + half * n}, and ${end}` : `${i.start} and ${end}`,
      timeline,
      ages: g.map((_, j) => ({
        age: j === k - 1 ? `${j * n}+` : n === 1 ? `${j}` : `${j * n}–${j * n + n - 1}`,
        begin: first[j],
        middle: half > 0 ? mid[j] : null,
        end: p[j],
      })),
    };
  },
  examples: [
    {
      title: 'Women over 30 years, in thousands',
      inputs: { groups: WOMEN, newborn: 99.5, share: 48.8 },
      outputs: {
        initial: 4680,
        final: 4789.394,
        tfr: 1.675,
        growth: 0.077,
        timeline: [
          {},
          { births: 277.787 },
          {},
          {},
          {},
          {},
          { births: 244.54, young: 15.918, old: 20.181 },
        ],
      },
      tolerance: 0.002,
    },
    {
      title: 'Four broad age groups',
      inputs: { groups: SMALL, width: 10, periods: 3, newborn: 97 },
      outputs: {
        final: 3963.161,
        timeline: [{ old: null }, {}, {}, {}],
        tfr: 1.2,
        ages: [{ end: 1111.337 }, { end: 1017.754 }, { end: 880.77 }, { end: 953.3 }],
      },
      tolerance: 0.002,
    },
    {
      title: 'Higher fertility and immigration',
      inputs: {
        groups: SMALL.map((r, j) => ({ ...r, migration: [20, 50, 30, 0][j] })),
        width: 10,
        periods: 3,
        newborn: 97,
        scale: 120,
      },
      outputs: { final: 5302.857, timeline: [{}, {}, {}, { births: 1748.091 }] },
      tolerance: 0.002,
    },
  ],
});

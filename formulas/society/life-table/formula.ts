import { check, defineFormula, f } from 'formulast';
import { num, PRESTON, pct } from '../_shared/fields';

// England, males, 1998–2000: age, person-years, deaths.
const ENGLAND = [
  [0, 894146, 5651],
  [1, 3711609, 1071],
  [5, 5103517, 654],
  [10, 4788565, 781],
  [15, 4793794, 2527],
  [20, 4643359, 3627],
  [25, 5620487, 4921],
  [30, 6245244, 6139],
  [35, 5988450, 7363],
  [40, 5076082, 9372],
  [45, 4735027, 14206],
  [50, 4981283, 23696],
  [55, 3878763, 31702],
  [60, 3466624, 47754],
  [65, 3074475, 72157],
  [70, 2626525, 105230],
  [75, 2075460, 135473],
  [80, 1088004, 114357],
  [85, 782553, 145116],
].map(([age, people, deaths]) => ({ age, deaths, people }));
const rates = (xs: [number, number][]) => xs.map(([age, rate]) => ({ age, rate }));
const years = (label: string, help?: string) =>
  f.number({ label, help, unit: 'years', decimals: 2 });

export default defineFormula({
  title: 'Life table',
  summary:
    'Builds a period life table from age-specific mortality, giving survivorship and life expectancy at each age.',
  about:
    'A period life table follows a hypothetical 100,000 people through the death rates observed in one period. Chiang’s method turns each rate into the probability of dying within the interval. List intervals from youngest to oldest by their starting age; the last one is open-ended and its remaining years equal 1 ÷ the death rate. Those who die are assumed to live through half the interval, or a tenth of it in the first year of life. Enter counts over the same span, such as three years of deaths with three years of population summed. Small populations give unstable estimates.',
  tags: [
    'life expectancy',
    'abridged life table',
    'chiang method',
    'survivorship',
    'mortality table',
    'how to find life expectancy',
    'age specific death rate',
    'period life table',
    'demography',
  ],
  equation:
    'M = deaths ÷ person-years\nq = nM ÷ (1 + (1 − a) nM)\nd = l × q\nL = n (l − d) + a n d; last interval L = l ÷ M\nT = sum of L from this age on\ne = T ÷ l',
  sources: [
    { title: 'Chiang, The Life Table and its Applications (1984)' },
    {
      title:
        'Williams, Dinsdale, and Eayres, Calculating Life Expectancy in Small Areas, SEPHO (2005)',
      url: 'https://www.sepho.org.uk/files/download.aspx-urlid-9847-urlt-1.pdf',
    },
    PRESTON,
  ],
  inputs: {
    basis: f.choice({
      label: 'Data entered as',
      default: 'counts',
      options: { counts: 'Deaths and population', rates: 'Death rates per 1,000' },
    }),
    groups: f.table({
      label: 'Age groups',
      help: 'Youngest first. The last group is open-ended.',
      max: 120,
      default: [],
      when: { basis: 'counts' },
      columns: {
        age: f.number({ label: 'Starting age', min: 0, max: 130 }),
        deaths: f.number({ label: 'Deaths', min: 0, max: 1e10 }),
        people: f.number({ label: 'Person-years', min: 0.001, max: 1e11 }),
      },
    }),
    rates: f.table({
      label: 'Age groups',
      help: 'Youngest first. The last group is open-ended.',
      max: 120,
      default: [],
      when: { basis: 'rates' },
      columns: {
        age: f.number({ label: 'Starting age', min: 0, max: 130 }),
        rate: f.number({ label: 'Deaths per 1,000 a year', min: 0, max: 100000 }),
      },
    }),
    at: f.number({
      label: 'Report life expectancy at age',
      help: 'The starting age of one of the groups.',
      min: 0,
      max: 130,
      default: 65,
    }),
    infant: f.number({
      label: 'Fraction lived by those dying at age 0',
      help: 'Applies when the first group is ages 0 to 1.',
      min: 0,
      max: 1,
      default: 0.1,
      step: 0.01,
      advanced: true,
    }),
  },
  outputs: {
    e0: years('Life expectancy at the first age'),
    eAt: f.optional(years('Life expectancy at the chosen age')),
    survive: f.optional(pct('Surviving to the chosen age')),
    median: f.optional(years('Median age at death', 'The age by which half the cohort has died.')),
    table: f.table({
      label: 'Life table',
      columns: {
        age: f.number({ label: 'Age' }),
        m: num('M per 1,000'),
        q: num('q', 5),
        l: num('l', 0),
        d: num('d', 0),
        lived: num('L', 0),
        total: num('T', 0),
        e: num('e', 2),
      },
    }),
  },
  chart: { type: 'line', table: 'table', x: 'age', y: ['l'], title: 'Survivors out of 100,000' },
  compute: (i) => {
    const field = i.basis === 'counts' ? 'groups' : 'rates';
    const g =
      i.basis === 'counts'
        ? i.groups.map((r) => ({ age: r.age, m: r.deaths / r.people }))
        : i.rates.map((r) => ({ age: r.age, m: r.rate / 1000 }));
    const k = g.length;
    check(k >= 2, 'Enter at least two age groups.', field);
    let l = 100000;
    const t = g.map((r, j) => {
      const m = r.m;
      let q = 1;
      let L: number;
      if (j < k - 1) {
        const n = g[j + 1].age - r.age;
        check(n > 0, 'List age groups from youngest to oldest without repeats.', field);
        const a = r.age === 0 && n === 1 ? i.infant : 0.5;
        q = (n * m) / (1 + (1 - a) * n * m);
        check(q < 1, `The death rate at age ${r.age} is too high for a ${n}-year interval.`, field);
        L = n * l * (1 - q) + a * n * l * q;
      } else {
        check(m > 0, 'The open-ended last group needs a death rate above zero.', field);
        L = l / m;
      }
      const row = { age: r.age, m: m * 1000, q, l, d: l * q, lived: L, total: 0, e: 0 };
      l -= row.d;
      return row;
    });
    let T = 0;
    for (let j = k - 1; j >= 0; j--) {
      T += t[j].lived;
      t[j].total = T;
      t[j].e = T / t[j].l;
    }
    let median: number | null = null;
    for (let j = 0; j < k - 1; j++)
      if (t[j].l >= 50000 && t[j + 1].l < 50000)
        median = t[j].age + ((t[j].l - 50000) / t[j].d) * (t[j + 1].age - t[j].age);
    const hit = t.find((r) => r.age === i.at);
    return {
      e0: t[0].e,
      eAt: hit ? hit.e : null,
      survive: hit ? hit.l / 1000 : null,
      median,
      table: t,
    };
  },
  examples: [
    {
      title: 'England, males, 1998–2000',
      inputs: { groups: ENGLAND },
      outputs: { e0: 75.44, eAt: 15.61, survive: 82.804 },
      tolerance: 0.006,
    },
    {
      title: 'Rates in 20-year groups',
      inputs: {
        basis: 'rates',
        rates: rates([
          [0, 2],
          [20, 3],
          [40, 10],
          [60, 40],
          [80, 150],
        ]),
        at: 60,
      },
      outputs: {
        e0: 67.406,
        eAt: 17.1429,
        table: [{ q: 0.0392 }, {}, {}, { l: 74030.42 }, { e: 6.6667 }],
      },
      tolerance: 0.01,
    },
    {
      title: 'High infant mortality',
      inputs: {
        basis: 'rates',
        rates: rates([
          [0, 50],
          [1, 10],
          [5, 4],
          [25, 10],
          [45, 30],
          [65, 100],
        ]),
      },
      outputs: {
        e0: 51.9866,
        eAt: 10,
        table: [{ lived: 95693.78 }, { e: 53.594 }, {}, {}, {}, {}],
      },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: {
        basis: 'rates',
        rates: rates([
          [0, 5],
          [50, 0],
        ]),
      },
      message: 'above zero',
    },
  ],
});

import { defineFormula, f } from 'formulast';

const sets = (n: number) => ['a', 'b', 'c', 'd'].slice(0, n);

export default defineFormula({
  title: 'Curve sampler',
  summary: 'Draws overlaps, stacked areas, and grouped step curves.',
  about: 'A fixture for tests. It covers Venn diagrams, charts over grids, and grouped lines.',
  tags: ['venn', 'survival'],
  inputs: {
    view: f.choice({
      label: 'View',
      options: { venn: 'Venn diagram', area: 'Stacked area', steps: 'Steps' },
      default: 'venn',
    }),
    sets: f.choice({
      label: 'Sets',
      options: { three: 'Three', four: 'Four' },
      default: 'three',
      when: { view: 'venn' },
    }),
  },
  outputs: {
    people: f.integer({ label: 'People' }),
    regions: f.hidden(
      f.table({
        label: 'Regions',
        columns: {
          a: f.boolean({ label: 'Email' }),
          b: f.boolean({ label: 'Phone' }),
          c: f.boolean({ label: 'Chat' }),
          d: f.boolean({ label: 'Store' }),
          n: f.integer({ label: 'People' }),
        },
      }),
    ),
    series: f.hidden(f.grid({ label: 'Series' })),
    curve: f.hidden(
      f.table({
        label: 'Curve',
        columns: {
          t: f.number({ label: 'Time', unit: 'mo' }),
          arm: f.text({ label: 'Arm' }),
          s: f.percent({ label: 'Remaining' }),
          seen: f.optional(f.percent({ label: 'Censored' })),
        },
      }),
    ),
  },
  headline: false,
  chart: [
    {
      type: 'venn',
      table: 'regions',
      sets: sets(3),
      value: 'n',
      when: { view: 'venn', sets: 'three' },
    },
    {
      type: 'venn',
      table: 'regions',
      sets: sets(4),
      value: 'n',
      when: { view: 'venn', sets: 'four' },
    },
    { type: 'area', table: 'series', stacked: true, when: { view: 'area' } },
    {
      type: 'line',
      table: 'curve',
      x: 't',
      y: ['s'],
      group: 'arm',
      curve: 'step',
      points: ['seen'],
      when: { view: 'steps' },
    },
  ],
  compute: ({ sets: which }) => {
    const n = { three: 3, four: 4 }[which];
    const regions = [];
    for (let m = 1; m < 2 ** n; m++)
      regions.push({ a: !!(m & 1), b: !!(m & 2), c: !!(m & 4), d: !!(m & 8), n: m * 3 });
    const curve = [];
    for (const [arm, drop] of [
      ['Treated', 8],
      ['Control', 15],
    ] as const)
      for (let i = 0; i <= 5; i++)
        curve.push({ t: i * 3, arm, s: 100 - drop * i, seen: i % 2 ? 100 - drop * i : null });
    return {
      people: regions.reduce((t, r) => t + r.n, 0),
      regions,
      series: {
        columns: ['Year', 'Solar', 'Wind', 'Hydro'],
        rows: [0, 1, 2, 3, 4].map((i) => [2020 + i, 5 + 4 * i, 10 + 2 * i, 20]),
      },
      curve,
    };
  },
  examples: [
    { title: 'Three sets', inputs: {}, outputs: { people: 84 } },
    { title: 'Four sets', inputs: { sets: 'four' }, outputs: { people: 360 } },
  ],
});

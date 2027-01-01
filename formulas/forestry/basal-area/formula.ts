import { defineFormula, f } from 'formulast';
import { DENDROMETRY, measure, OSU, result, section, units } from '../_shared/common';

export default defineFormula({
  title: 'Basal area',
  summary:
    'Calculates basal area per tree and per acre, trees per acre, and average diameter from a tally.',
  about:
    'Basal area is the cross-section of a trunk at breast height. Added up over an acre or hectare, it measures how crowded a stand is. On fixed plots, every tree counts equally. With a prism or angle gauge, each tree counted stands for the same amount of basal area, so small trees represent more stems than large ones. The quadratic mean diameter is the diameter of the tree with average basal area, which is the figure foresters use for stocking. Tally by diameter class or one tree per row.',
  tags: [
    'basal area',
    'trees per acre',
    'tpa',
    'dbh',
    'quadratic mean diameter',
    'prism cruise',
    'forest inventory',
    'how to calculate basal area',
  ],
  equation:
    'per tree = π/4 × D² (0.005454 × D² for inches to ft²)\nfixed plot: trees per acre = count ÷ (plot area × plots)\nprism: trees per acre = count × BAF ÷ (per tree × points)\nQMD = √(Σ nD² ÷ Σ n)',
  sources: [OSU, DENDROMETRY],
  inputs: {
    units: units(),
    method: f.choice({
      label: 'Sampling method',
      default: 'plot',
      options: { plot: 'Fixed-area plots', prism: 'Prism or angle gauge' },
    }),
    trees: f.table({
      label: 'Trees tallied',
      min: 1,
      max: 300,
      columns: {
        dbh: measure('in', 'cm', { label: 'Diameter at breast height', min: 0.5, max: 200 }),
        count: f.number({
          label: 'Count',
          min: 0.5,
          max: 100000,
          default: 1,
          help: 'Count a borderline prism tree as 0.5.',
        }),
      },
    }),
    plot: measure(
      'acres',
      'ha',
      { label: 'Area of one plot', min: 0.001, max: 1000, default: 0.1, when: { method: 'plot' } },
      { default: 0.05 },
    ),
    baf: measure(
      'ft²/acre',
      'm²/ha',
      { label: 'Basal area factor', min: 0.5, max: 100, default: 10, when: { method: 'prism' } },
      { default: 2 },
    ),
    plots: f.integer({
      label: 'Number of plots or points',
      min: 1,
      max: 10000,
      default: 1,
      help: 'The tally should cover all of them.',
    }),
  },
  outputs: {
    perArea: result('Basal area', 'ft²/acre', 'm²/ha', 1),
    treesPerArea: result('Trees', 'per acre', 'per ha', 0),
    qmd: result('Quadratic mean diameter', 'in', 'cm', 1),
    meanDbh: result('Arithmetic mean diameter', 'in', 'cm', 1),
    perTree: result('Average basal area per tree', 'ft²', 'm²', 3),
    spacing: result('Average spacing', 'ft', 'm', 1),
    classes: f.table({
      label: 'By diameter',
      max: 300,
      columns: {
        dbh: result('Diameter', 'in', 'cm', 1),
        each: result('Per tree', 'ft²', 'm²', 3),
        trees: result('Trees', 'per acre', 'per ha', 1),
        area: result('Basal area', 'ft²/acre', 'm²/ha', 1),
      },
    }),
  },
  compute: ({ units, method, trees, plot, baf, plots }) => {
    const us = units === 'us';
    const bySize = new Map<number, number>();
    for (const t of trees) bySize.set(t.dbh, (bySize.get(t.dbh) ?? 0) + t.count);
    let n = 0;
    let ba = 0;
    let dSum = 0;
    const classes = [...bySize.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([dbh, count]) => {
        const each = section(dbh, us);
        const t = method === 'plot' ? count / (plot * plots) : (count * baf) / each / plots;
        n += t;
        ba += t * each;
        dSum += t * dbh;
        return { dbh, each, trees: t, area: t * each };
      });
    return {
      perArea: ba,
      treesPerArea: n,
      qmd: Math.sqrt(ba / n / section(1, us)),
      meanDbh: dSum / n,
      perTree: ba / n,
      spacing: Math.sqrt((us ? 43560 : 10000) / n),
      classes,
    };
  },
  examples: [
    {
      title: 'Tenth-acre plot in mixed hardwoods',
      inputs: {
        trees: [
          { dbh: 8, count: 4 },
          { dbh: 10, count: 6 },
          { dbh: 12, count: 5 },
          { dbh: 14, count: 3 },
          { dbh: 16, count: 1 },
        ],
      },
      outputs: {
        perArea: 131.9905247,
        treesPerArea: 190,
        qmd: 11.28576187,
        meanDbh: 11.05263158,
        perTree: 0.694686972,
        spacing: 15.14143844,
      },
    },
    {
      title: '14 trees on ten twentieth-acre plots',
      inputs: { trees: [{ dbh: 12, count: 14 }], plot: 0.05, plots: 10 },
      outputs: { treesPerArea: 28, perTree: 0.7854, perArea: 21.99 },
      tolerance: 0.01,
    },
    {
      title: 'Prism point with a factor of 10',
      inputs: { method: 'prism', trees: [{ dbh: 12 }, { dbh: 14 }, { dbh: 16 }] },
      outputs: {
        perArea: 30,
        treesPerArea: 29.24,
        classes: [{ trees: 12.73 }, { trees: 9.35 }, { trees: 7.16 }],
      },
      tolerance: 0.01,
    },
    {
      title: 'Metric plots',
      inputs: {
        units: 'metric',
        plots: 2,
        trees: [
          { dbh: 20, count: 5 },
          { dbh: 25, count: 8 },
          { dbh: 30, count: 6 },
          { dbh: 35, count: 2 },
        ],
      },
      outputs: {
        perArea: 11.66316273,
        treesPerArea: 210,
        qmd: 26.59215781,
        meanDbh: 26.19047619,
        perTree: 0.05553887013,
        spacing: 6.900655593,
      },
    },
    {
      title: 'Metric prism points',
      inputs: {
        units: 'metric',
        method: 'prism',
        plots: 3,
        trees: [
          { dbh: 20, count: 5 },
          { dbh: 25, count: 8 },
          { dbh: 30, count: 6 },
          { dbh: 35, count: 2 },
        ],
      },
      outputs: {
        perArea: 14,
        treesPerArea: 285.1998837,
        qmd: 25.00025308,
        meanDbh: 24.61784536,
        perTree: 0.04908837907,
        spacing: 5.921412661,
      },
    },
  ],
});

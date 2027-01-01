import { defineFormula, f } from 'formulast';

const VIEWS = {
  heat: 'Heatmap',
  net: 'Network',
  box: 'Box plot',
  tree: 'Decision tree',
};

export default defineFormula({
  title: 'Diagram sampler',
  summary: 'Draws one of several diagrams from sample data.',
  about: 'A fixture for tests. Each choice shows a different declared view.',
  tags: ['diagram', 'sampler'],
  inputs: {
    view: f.choice({ label: 'View', options: VIEWS, default: 'heat' }),
    scale: f.number({ label: 'Scale', min: 1, max: 10, default: 1 }),
  },
  outputs: {
    shown: f.text({ label: 'Showing' }),
    matrix: f.grid({
      label: 'Matrix',
      labels: true,
      of: f.number({ label: 'Correlation', decimals: 2 }),
    }),
    moves: f.hidden(f.grid({ label: 'Moves', labels: true, of: f.number({ label: 'Chance' }) })),
    spread: f.hidden(
      f.table({
        label: 'Spread',
        columns: {
          g: f.text({ label: 'Group' }),
          lo: f.number({ label: 'Low' }),
          a: f.number({ label: 'Q1' }),
          m: f.number({ label: 'Score' }),
          b: f.number({ label: 'Q3' }),
          hi: f.number({ label: 'High' }),
          out: f.optional(f.text({ label: 'Outliers' })),
        },
      }),
    ),
    nodes: f.hidden(
      f.table({
        label: 'Nodes',
        columns: {
          name: f.text({ label: 'Node' }),
          up: f.optional(f.text({ label: 'Parent' })),
          how: f.optional(f.text({ label: 'Branch' })),
          worth: f.money({ label: 'Worth' }),
          best: f.boolean({ label: 'Best' }),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'heatmap',
      table: 'matrix',
      center: 0,
      range: [-1, 1],
      when: { view: 'heat' },
      open: true,
    },
    { type: 'network', table: 'moves', when: { view: 'net' } },
    {
      type: 'box',
      table: 'spread',
      x: 'g',
      low: 'lo',
      q1: 'a',
      median: 'm',
      q3: 'b',
      high: 'hi',
      outliers: 'out',
      lines: [{ y: 50, label: 'Pass' }],
      when: { view: 'box' },
    },
    {
      type: 'tree',
      table: 'nodes',
      label: 'name',
      parent: 'up',
      edge: 'how',
      value: 'worth',
      chosen: 'best',
      when: { view: 'tree' },
    },
  ],
  compute: ({ view, scale }) => {
    const names = ['Height', 'Weight', 'Age', 'Sleep'];
    const m = [
      [1, 0.72, 0.1, -0.05],
      [0.72, 1, 0.35, -0.4],
      [0.1, 0.35, 1, -0.85],
      [-0.05, -0.4, -0.85, 1],
    ];
    const states = ['Sunny', 'Cloudy', 'Rain'];
    const k = scale;
    return {
      shown: VIEWS[view],
      matrix: { columns: names, labels: names, rows: m },
      moves: {
        columns: states,
        labels: states,
        rows: [
          [0.6, 0.3, 0.1],
          [0.4, 0.4, 0.2],
          [0, 0.5, 0.5],
        ],
      },
      spread: [
        {
          g: 'North',
          lo: 30 * k,
          a: 42 * k,
          m: 55 * k,
          b: 64 * k,
          hi: 80 * k,
          out: `${90 * k}, ${95 * k}`,
        },
        { g: 'South', lo: 20 * k, a: 35 * k, m: 44 * k, b: 52 * k, hi: 70 * k, out: null },
        { g: 'East', lo: 45 * k, a: 55 * k, m: 60 * k, b: 70 * k, hi: 85 * k, out: null },
      ],
      nodes: [
        { name: 'Launch?', up: null, how: null, worth: 600 * k, best: true },
        { name: 'Big launch', up: 'Launch?', how: 'Go big', worth: 600 * k, best: true },
        { name: 'Small launch', up: 'Launch?', how: 'Go small', worth: 400 * k, best: false },
        { name: 'Hit', up: 'Big launch', how: '60%', worth: 1200 * k, best: true },
        { name: 'Miss', up: 'Big launch', how: '40%', worth: -300 * k, best: false },
        { name: 'Steady', up: 'Small launch', how: '100%', worth: 400 * k, best: false },
      ],
    };
  },
  examples: [
    { title: 'Heatmap', inputs: {}, outputs: { shown: 'Heatmap' } },
    { title: 'Tree', inputs: { view: 'tree' }, outputs: { shown: 'Decision tree' } },
  ],
});

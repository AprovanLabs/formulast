import { defineFormula, f } from 'formulast';

const c = (label: string, d: number) => f.number({ label, min: 0, max: 1, step: 0.01, default: d });

export default defineFormula({
  title: 'Bend curve',
  summary: 'Shapes a curve through two movable control points.',
  about: 'A fixture for tests. It has a custom canvas and a declared chart with handles.',
  tags: ['bezier', 'easing'],
  layout: 'canvas',
  inputs: {
    x1: c('First x', 0.25),
    y1: c('First y', 0.1),
    x2: c('Second x', 0.25),
    y2: c('Second y', 1),
    marks: f.table({
      label: 'Marks',
      max: 6,
      default: [{ at: 0.5 }],
      columns: { at: f.number({ label: 'Mark', min: 0, max: 1, step: 0.05 }) },
    }),
    tiles: f.list({
      label: 'Tiles',
      of: f.text({ label: 'Tile' }),
      max: 12,
      default: ['a', '-', '-', 'b', '-', '-', '-', '-'],
    }),
  },
  outputs: {
    css: f.text({ label: 'CSS' }),
    painted: f.integer({ label: 'Painted tiles' }),
    curve: f.hidden(
      f.table({
        label: 'Curve',
        columns: { x: f.number({ label: 'Time' }), y: f.number({ label: 'Progress' }) },
      }),
    ),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'x',
    y: ['y'],
    xRange: [0, 1],
    yRange: [0, 1],
    handles: [{ x: 'at', rows: 'marks' }],
  },
  compute: ({ x1, y1, x2, y2, tiles }) => {
    const b = (p: number, q: number, t: number) =>
      3 * (1 - t) ** 2 * t * p + 3 * (1 - t) * t * t * q + t ** 3;
    const curve = [];
    for (let i = 0; i <= 40; i++) curve.push({ x: b(x1, x2, i / 40), y: b(y1, y2, i / 40) });
    return {
      css: `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`,
      painted: tiles.filter((t) => t !== '-').length,
      curve,
    };
  },
  examples: [
    { title: 'Ease', inputs: {}, outputs: { css: 'cubic-bezier(0.25, 0.1, 0.25, 1)', painted: 2 } },
    {
      title: 'Linear',
      inputs: { x1: 0, y1: 0, x2: 1, y2: 1 },
      outputs: { css: 'cubic-bezier(0, 0, 1, 1)' },
    },
  ],
});

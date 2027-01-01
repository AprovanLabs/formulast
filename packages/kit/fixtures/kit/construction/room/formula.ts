import { defineFormula, f } from 'formulast';
import { overlap, unionArea } from 'formulast/lib/layout';

const len = (label: string) => f.number({ label, unit: 'm', min: 0, max: 20, step: 0.1 });

export default defineFormula({
  title: 'Room plan',
  summary: 'Places furniture in a room and measures the free floor.',
  about: 'A fixture for tests. Furniture is dragged on a declared layout.',
  tags: ['room', 'furniture'],
  layout: 'canvas',
  inputs: {
    width: f.number({ label: 'Room width', unit: 'm', min: 2, max: 20, default: 6 }),
    depth: f.number({ label: 'Room depth', unit: 'm', min: 2, max: 20, default: 4 }),
    items: f.table({
      label: 'Furniture',
      min: 1,
      max: 20,
      columns: {
        name: f.text({ label: 'Name' }),
        x: len('Left'),
        y: len('Top'),
        w: f.number({ label: 'Width', unit: 'm', min: 0.2, max: 20, step: 0.1 }),
        h: f.number({ label: 'Depth', unit: 'm', min: 0.2, max: 20, step: 0.1 }),
      },
    }),
  },
  outputs: {
    free: f.number({ label: 'Free floor', unit: 'm²', decimals: 1 }),
    clashes: f.integer({ label: 'Overlaps' }),
    plan: f.hidden(
      f.table({
        label: 'Plan',
        columns: {
          name: f.text({ label: 'Name' }),
          x: f.number({ label: 'Left', unit: 'm' }),
          y: f.number({ label: 'Top', unit: 'm' }),
          w: f.number({ label: 'Width', unit: 'm' }),
          h: f.number({ label: 'Depth', unit: 'm' }),
          state: f.text({ label: 'State' }),
        },
      }),
    ),
  },
  chart: {
    type: 'layout',
    table: 'plan',
    x: 'x',
    y: 'y',
    width: 'w',
    height: 'h',
    label: 'name',
    group: 'state',
    bounds: ['width', 'depth'],
    drag: 'items',
    resize: true,
  },
  compute: ({ width, depth, items }) => {
    let clashes = 0;
    const hit = items.map(() => false);
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++)
        if (overlap(items[i], items[j]) > 1e-9) {
          clashes++;
          hit[i] = hit[j] = true;
        }
    return {
      free: Math.max(0, width * depth - unionArea(items)),
      clashes,
      plan: items.map((it, i) => ({ ...it, state: hit[i] ? 'Overlapping' : 'Clear' })),
    };
  },
  examples: [
    {
      title: 'Living room',
      inputs: {
        items: [
          { name: 'Sofa', x: 0.5, y: 0.5, w: 2, h: 1 },
          { name: 'Table', x: 3.5, y: 2, w: 1.5, h: 1 },
          { name: 'Shelf', x: 5.5, y: 0, w: 0.5, h: 1.6 },
        ],
      },
      outputs: { free: 19.7, clashes: 0 },
    },
    {
      title: 'Clash',
      inputs: {
        items: [
          { name: 'A', x: 0, y: 0, w: 2, h: 2 },
          { name: 'B', x: 1, y: 1, w: 2, h: 2 },
        ],
      },
      outputs: { free: 17, clashes: 1 },
    },
  ],
});

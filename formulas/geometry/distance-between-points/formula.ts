import { defineFormula, f } from 'formulast';
import { angle, bearing, coord, out, tuple } from '../_shared/geo';

export default defineFormula({
  title: 'Distance between two points',
  summary: 'Measures the distance, midpoint, slope, and direction between two points in 2D or 3D.',
  about:
    'Enter the coordinates of two points on a flat grid. Leave both z values at 0 for two dimensions. The straight-line distance is Euclidean; the Manhattan distance follows the grid lines instead. Slope and direction describe the path in the xy plane, with direction measured counterclockwise from the positive x axis. For places on Earth given by latitude and longitude, use a great-circle distance.',
  tags: [
    'distance formula',
    'euclidean distance',
    'midpoint',
    'slope',
    'manhattan distance',
    'coordinates',
    'gradient',
    '3d distance',
    'how far apart are two points',
  ],
  equation:
    'd = √((x₂ − x₁)² + (y₂ − y₁)² + (z₂ − z₁)²)\nmidpoint = ((x₁ + x₂)/2, (y₁ + y₂)/2, (z₁ + z₂)/2)\nslope = (y₂ − y₁) ÷ (x₂ − x₁)',
  inputs: {
    x1: coord('x₁'),
    y1: coord('y₁'),
    x2: coord('x₂'),
    y2: coord('y₂'),
    z1: f.number({ label: 'z₁', min: -1e9, max: 1e9, default: 0, advanced: true }),
    z2: f.number({ label: 'z₂', min: -1e9, max: 1e9, default: 0, advanced: true }),
  },
  outputs: {
    distance: out('Distance'),
    midpoint: f.text({ label: 'Midpoint' }),
    midX: out('Midpoint x'),
    midY: out('Midpoint y'),
    midZ: out('Midpoint z'),
    slope: f.optional(out('Slope', 'Blank for a vertical line.')),
    direction: angle('Direction'),
    manhattan: out('Manhattan distance'),
  },
  compute: ({ x1, y1, z1, x2, y2, z2 }) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const m = [(x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2];
    return {
      distance: Math.hypot(dx, dy, dz),
      midpoint: tuple(z1 === 0 && z2 === 0 ? m.slice(0, 2) : m),
      midX: m[0],
      midY: m[1],
      midZ: m[2],
      slope: dx === 0 ? null : dy / dx,
      direction: bearing(dy, dx),
      manhattan: Math.abs(dx) + Math.abs(dy) + Math.abs(dz),
    };
  },
  examples: [
    {
      title: 'Two points on a plane',
      inputs: { x1: 1, y1: 2, x2: 7, y2: 10 },
      outputs: {
        distance: 10,
        midpoint: '(4, 6)',
        slope: 1.333333333,
        direction: 53.13010235,
        manhattan: 14,
      },
    },
    {
      title: 'In three dimensions',
      inputs: { x1: 1, y1: 2, z1: 3, x2: 3, y2: 5, z2: 9 },
      outputs: { distance: 7, midpoint: '(2, 3.5, 6)', manhattan: 11 },
    },
    {
      title: 'Straight down',
      inputs: { x1: 2, y1: 5, x2: 2, y2: -1 },
      outputs: { distance: 6, slope: null, direction: 270 },
    },
  ],
});

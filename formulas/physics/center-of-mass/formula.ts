import { defineFormula, f, formatNumber, sum } from 'formulast';
import { textbook } from '../_shared/mechanics';

const coord = (label: string) => f.number({ label, min: -1e12, max: 1e12, default: 0 });

export default defineFormula({
  title: 'Center of mass',
  summary: 'Finds the balance point of a group of masses placed in one, two, or three dimensions.',
  about:
    'The center of mass is the average position of the masses, weighted by how heavy each one is. List each mass with its coordinates. Any units work as long as all masses share one and all coordinates share one. Leave z at zero for a flat layout. For extended objects, enter each part’s mass at that part’s own center. The result can fall in empty space between the masses.',
  tags: [
    'center of mass',
    'center of gravity',
    'centre of mass',
    'centroid',
    'balance point',
    'barycenter',
    'where is the center of mass',
  ],
  equation: 'x̄ = Σ mᵢ·xᵢ ÷ Σ mᵢ\nȳ = Σ mᵢ·yᵢ ÷ Σ mᵢ\nz̄ = Σ mᵢ·zᵢ ÷ Σ mᵢ',
  sources: [textbook(1, '9-6-center-of-mass', 'Center of Mass')],
  inputs: {
    masses: f.table({
      label: 'Masses',
      min: 1,
      max: 100,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40, default: '' }),
        mass: f.number({ label: 'Mass', min: 1e-12, max: 1e30 }),
        x: coord('x'),
        y: coord('y'),
        z: coord('z'),
      },
    }),
  },
  outputs: {
    point: f.text({ label: 'Center of mass' }),
    cx: f.number({ label: 'x' }),
    cy: f.number({ label: 'y' }),
    cz: f.optional(f.number({ label: 'z' })),
    total: f.number({ label: 'Total mass' }),
    parts: f.table({
      label: 'Each mass',
      columns: {
        name: f.text({ label: 'Name' }),
        share: f.percent({ label: 'Share of mass', decimals: 1 }),
        distance: f.number({ label: 'Distance from center' }),
      },
    }),
  },
  compute: ({ masses }) => {
    const total = sum(masses.map((p) => p.mass));
    const avg = (k: 'x' | 'y' | 'z') => sum(masses.map((p) => (p.mass / total) * p[k]));
    const [cx, cy, cz] = [avg('x'), avg('y'), avg('z')];
    const flat = masses.every((p) => p.z === 0);
    const show = (v: number) => formatNumber(v);
    return {
      point: `(${(flat ? [cx, cy] : [cx, cy, cz]).map(show).join(', ')})`,
      cx,
      cy,
      cz: flat ? null : cz,
      total,
      parts: masses.map((p, i) => ({
        name: p.name.trim() || `Mass ${i + 1}`,
        share: (100 * p.mass) / total,
        distance: Math.hypot(p.x - cx, p.y - cy, p.z - cz),
      })),
    };
  },
  examples: [
    {
      title: 'Three masses on a table',
      inputs: {
        masses: [
          { name: 'A', mass: 2, x: 0, y: 0 },
          { name: 'B', mass: 3, x: 4, y: 0 },
          { name: 'C', mass: 5, x: 2, y: 3 },
        ],
      },
      outputs: { cx: 2.2, cy: 1.5, cz: null, total: 10, point: '(2.2, 1.5)' },
    },
    {
      title: 'Earth and Moon (10²² kg, km)',
      inputs: {
        masses: [
          { name: 'Earth', mass: 597.2, x: 0 },
          { name: 'Moon', mass: 7.342, x: 384400 },
        ],
      },
      outputs: { cx: 4668.43462 },
    },
    {
      title: 'Masses in three dimensions',
      inputs: {
        masses: [
          { mass: 1, x: 0, y: 0, z: 0 },
          { mass: 1, x: 2, y: 0, z: 0 },
          { mass: 2, x: 0, y: 4, z: 6 },
        ],
      },
      outputs: { cx: 0.5, cy: 2, cz: 3, point: '(0.5, 2, 3)' },
    },
  ],
});

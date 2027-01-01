import { check, defineFormula, f } from 'formulast';
import { finite, out, readMatrix, show } from '../_shared/num';

const num = (label: string, help?: string) => f.number({ label, help, min: -1e12, max: 1e12 });
const corner = (label: string, help?: string) =>
  f.optional(f.number({ label, help, min: -1e12, max: 1e12, when: { source: 'corners' } }));

/** Index of the cell holding v on an ascending axis. */
function cell(axis: number[], v: number) {
  let i = 0;
  while (i < axis.length - 2 && v > axis[i + 1]) i++;
  return i;
}

export default defineFormula({
  title: 'Bilinear interpolation',
  summary: 'Estimates a value between known points on a two-dimensional grid.',
  about:
    'Bilinear interpolation blends the four surrounding values of a grid, first along x and then along y. It is common for reading between the rows and columns of engineering tables and for resampling images. Give the four corners of one cell, or paste a whole table: the first row lists the x values, and each later row starts with its y value. Grid spacing may be uneven. Points outside the grid are refused unless you allow extrapolation, which extends the edge cell and can be unreliable.',
  tags: [
    'bilinear interpolation',
    '2d interpolation',
    'table lookup',
    'grid interpolation',
    'two way table',
    'interpolate between rows',
    'resampling',
    'value between four points',
  ],
  equation:
    't = (x − x₁) ÷ (x₂ − x₁); u = (y − y₁) ÷ (y₂ − y₁)\nR₁ = (1 − t)Q₁₁ + tQ₂₁; R₂ = (1 − t)Q₁₂ + tQ₂₂\nvalue = (1 − u)R₁ + uR₂',
  sources: [{ title: 'W. H. Press et al., Numerical Recipes, 3rd ed. (2007), section 3.6' }],
  inputs: {
    x: num('x to look up'),
    y: num('y to look up'),
    source: f.choice({
      label: 'Known values',
      default: 'corners',
      options: { corners: 'Four corners', grid: 'A whole grid' },
    }),
    x1: corner('x₁'),
    x2: corner('x₂'),
    y1: corner('y₁'),
    y2: corner('y₂'),
    q11: corner('Value at (x₁, y₁)'),
    q21: corner('Value at (x₂, y₁)'),
    q12: corner('Value at (x₁, y₂)'),
    q22: corner('Value at (x₂, y₂)'),
    grid: f.optional(
      f.text({
        label: 'Grid',
        help: 'First row: the x values. Each later row: a y value followed by its entries. A label in the top-left corner is optional.',
        multiline: true,
        maxLength: 10000,
        when: { source: 'grid' },
      }),
    ),
    extrapolate: f.boolean({ label: 'Allow extrapolation', default: false, advanced: true }),
  },
  outputs: {
    value: out('Interpolated value'),
    alongY1: out('Along the lower edge'),
    alongY2: out('Along the upper edge'),
    t: out('Fraction across x'),
    u: out('Fraction across y'),
    cell: f.text({ label: 'Cell used' }),
    slopeX: out('Change per unit x'),
    slopeY: out('Change per unit y'),
  },
  compute: (i) => {
    let xs: number[];
    let ys: number[];
    let g: number[][];
    if (i.source === 'corners') {
      const need = (k: 'x1' | 'x2' | 'y1' | 'y2' | 'q11' | 'q21' | 'q12' | 'q22') => {
        const v = i[k];
        check(v !== null, 'Fill in all four corners.', k);
        return v;
      };
      xs = [need('x1'), need('x2')];
      ys = [need('y1'), need('y2')];
      g = [
        [need('q11'), need('q21')],
        [need('q12'), need('q22')],
      ];
      check(xs[0] !== xs[1], 'x₁ and x₂ must differ.', 'x2');
      check(ys[0] !== ys[1], 'y₁ and y₂ must differ.', 'y2');
    } else {
      check(i.grid !== null, 'Enter the grid.', 'grid');
      const lines = i.grid
        .split(/[\n;]+/)
        .map((l) => l.split(/[\s,]+/).filter(Boolean))
        .filter((l) => l.length);
      check(
        lines.length >= 3,
        'Enter a header row of x values and at least two rows of data.',
        'grid',
      );
      check(lines.length <= 101, 'Use at most 100 rows.', 'grid');
      const width = lines[1].length;
      let head = lines[0];
      if (head.length === width) head = head.slice(1);
      check(head.length === width - 1, 'The first row needs one x value for each column.', 'grid');
      check(width >= 3 && width <= 101, 'Use between 2 and 100 columns.', 'grid');
      xs = readMatrix(head.join(' '), 'grid')[0];
      const body = readMatrix(
        lines
          .slice(1)
          .map((l) => l.join(' '))
          .join('\n'),
        'grid',
      );
      ys = body.map((r) => r[0]);
      g = body.map((r) => r.slice(1));
    }
    if (xs[0] > xs[xs.length - 1]) {
      xs.reverse();
      for (const r of g) r.reverse();
    }
    if (ys[0] > ys[ys.length - 1]) {
      ys.reverse();
      g.reverse();
    }
    const field = i.source === 'grid' ? 'grid' : 'x2';
    check(
      xs.every((v, k) => k === 0 || v > xs[k - 1]),
      'x values must be distinct and in order.',
      field,
    );
    check(
      ys.every((v, k) => k === 0 || v > ys[k - 1]),
      'y values must be distinct and in order.',
      field,
    );
    if (!i.extrapolate) {
      check(
        i.x >= xs[0] && i.x <= xs[xs.length - 1],
        `x must lie between ${show(xs[0])} and ${show(xs[xs.length - 1])}.`,
        'x',
      );
      check(
        i.y >= ys[0] && i.y <= ys[ys.length - 1],
        `y must lie between ${show(ys[0])} and ${show(ys[ys.length - 1])}.`,
        'y',
      );
    }
    const a = cell(xs, i.x);
    const b = cell(ys, i.y);
    const dx = xs[a + 1] - xs[a];
    const dy = ys[b + 1] - ys[b];
    const t = (i.x - xs[a]) / dx;
    const u = (i.y - ys[b]) / dy;
    const [q11, q21] = [g[b][a], g[b][a + 1]];
    const [q12, q22] = [g[b + 1][a], g[b + 1][a + 1]];
    const r1 = q11 + t * (q21 - q11);
    const r2 = q12 + t * (q22 - q12);
    return {
      value: finite(r1 + u * (r2 - r1)),
      alongY1: finite(r1),
      alongY2: finite(r2),
      t: finite(t),
      u: finite(u),
      cell: `x ${show(xs[a])} to ${show(xs[a + 1])}, y ${show(ys[b])} to ${show(ys[b + 1])}`,
      slopeX: finite(((1 - u) * (q21 - q11) + u * (q22 - q12)) / dx),
      slopeY: finite((r2 - r1) / dy),
    };
  },
  examples: [
    {
      title: 'Reading between table entries',
      inputs: {
        x: 35,
        y: 2.2,
        x1: 30,
        x2: 50,
        y1: 2,
        y2: 3,
        q11: 120,
        q21: 160,
        q12: 150,
        q22: 210,
      },
      outputs: { value: 137, alongY1: 130, alongY2: 165 },
    },
    {
      title: 'Lookup in a larger table',
      inputs: {
        x: 25,
        y: 3,
        source: 'grid',
        grid: 'load 10 20 40\n1 100 120 150\n2 110 135 170\n5 140 160 210',
      },
      outputs: { value: 153.3333333 },
    },
    {
      title: 'Extrapolating past the edge',
      inputs: {
        x: 3,
        y: 0.5,
        x1: 0,
        x2: 2,
        y1: 0,
        y2: 1,
        q11: 0,
        q21: 2,
        q12: 1,
        q22: 3,
        extrapolate: true,
      },
      outputs: { value: 3.5, slopeX: 1, slopeY: 1 },
    },
  ],
  refusals: [
    {
      inputs: { x: 5, y: 0.5, x1: 0, x2: 2, y1: 0, y2: 1, q11: 0, q21: 2, q12: 1, q22: 3 },
      message: 'between',
    },
  ],
});

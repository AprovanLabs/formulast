import { defineFormula, f } from 'formulast';
import { clean, out, reduce, scaleOf, show, writeMatrix } from '../_shared/num';

import { parseSystem } from './parse';

export default defineFormula({
  title: 'System of linear equations',
  summary: 'Solves simultaneous linear equations in up to six unknowns.',
  about:
    'Write one equation per line, such as 2x + 3y = 12. Unknowns are single letters, optionally followed by a digit, and may appear on either side. Fractions like 1/2x work too. You can instead give bare coefficients with the constant last, which also accepts exponents such as 1e3. The solver uses Gauss–Jordan elimination and reports whether there is one solution, none, or infinitely many. With infinitely many, it shows the general solution in terms of the free unknowns.',
  tags: [
    'simultaneous equations',
    'linear equations',
    'gaussian elimination',
    'solve for x and y',
    'rref',
    'linear algebra',
    'algebra',
    'system of equations',
    'how to solve for x and y',
  ],
  equation: 'A x = b\nsolved by Gauss–Jordan elimination on [A | b]',
  inputs: {
    equations: f.text({
      label: 'Equations',
      help: 'One per line, like 2x - y = 3.',
      multiline: true,
      maxLength: 1500,
    }),
  },
  outputs: {
    solution: f.text({ label: 'Solution' }),
    status: f.choice({
      label: 'Outcome',
      options: {
        unique: 'One solution',
        infinite: 'Infinitely many solutions',
        none: 'No solution',
      },
    }),
    rank: f.integer({ label: 'Independent equations (rank)' }),
    values: f.table({
      label: 'Values',
      columns: { name: f.text({ label: 'Unknown' }), value: out('Value') },
    }),
    reduced: f.text({ label: 'Reduced row echelon form', multiline: true }),
  },
  compute: ({ equations }) => {
    const { names, rows } = parseSystem(equations);
    const n = names.length;
    const { a, pivots } = reduce(rows, n);
    const bScale = Math.max(scaleOf(rows.map((r) => [r[n]])), 1e-300);
    const aScale = scaleOf(rows.map((r) => r.slice(0, n)));
    const tol = 1e-9 * Math.max(bScale, bScale / (aScale || 1));
    const rank = pivots.length;
    const reduced = writeMatrix(a);
    for (let i = rank; i < a.length; i++)
      if (Math.abs(a[i][n]) > tol)
        return { solution: 'No solution', status: 'none' as const, rank, values: [], reduced };
    const vs = Math.max(0, ...a.slice(0, rank).map((r) => Math.abs(r[n])));
    if (rank === n) {
      const values = names.map((name, i) => ({ name, value: clean(a[i][n], vs) }));
      return {
        solution: values.map((v) => `${v.name} = ${show(v.value, 8)}`).join(', '),
        status: 'unique' as const,
        rank,
        values,
        reduced,
      };
    }
    const free = names.map((_, j) => j).filter((j) => !pivots.includes(j));
    const parts = pivots.map((c, i) => {
      const k = clean(a[i][n], vs);
      let s = k === 0 ? '' : show(k, 8);
      for (const j of free) {
        const m = clean(-a[i][j], 1);
        if (m === 0) continue;
        const mag = Math.abs(m);
        const body = `${show(mag, 8) === '1' ? '' : show(mag, 8)}${names[j]}`;
        s += s ? ` ${m < 0 ? '-' : '+'} ${body}` : `${m < 0 ? '-' : ''}${body}`;
      }
      return `${names[c]} = ${s || '0'}`;
    });
    parts.push(`${free.map((j) => names[j]).join(', ')} free`);
    return { solution: parts.join(', '), status: 'infinite' as const, rank, values: [], reduced };
  },
  examples: [
    {
      title: 'Three unknowns',
      inputs: { equations: '2x + y - z = 8\n-3x - y + 2z = -11\n-2x + y + 2z = -3' },
      outputs: { status: 'unique', solution: 'x = 2, y = 3, z = -1', rank: 3 },
    },
    {
      title: 'Tickets for adults and children',
      inputs: { equations: 'a + c = 40\n12a + 7c = 380' },
      outputs: {
        values: [
          { name: 'a', value: 20 },
          { name: 'c', value: 20 },
        ],
      },
    },
    {
      title: 'Unknowns on both sides',
      inputs: { equations: 'y = 2x + 1\n3y = x + 13' },
      outputs: { values: [{ value: 2 }, { value: 5 }] },
    },
    {
      title: 'Coefficients only',
      inputs: { equations: '4 1 2 9\n1 5 -1 3\n2 -1 6 10' },
      outputs: {
        values: [{ value: 1.476744186 }, { value: 0.5581395349 }, { value: 1.26744186 }],
      },
    },
    {
      title: 'Dependent equations',
      inputs: { equations: 'x + y = 4\n2x + 2y = 8' },
      outputs: { status: 'infinite', solution: 'x = 4 - y, y free', rank: 1 },
    },
    {
      title: 'Parallel lines',
      inputs: { equations: 'x + y = 4\nx + y = 5' },
      outputs: { status: 'none' },
    },
    {
      title: 'Unknown named e',
      inputs: { equations: '3e + 2f = 10\ne - f = 1' },
      outputs: { solution: 'e = 2.4, f = 1.4' },
    },
    {
      title: 'Numbered unknown e1',
      inputs: { equations: '2e1 + x = 5\ne1 - x = 1' },
      outputs: { solution: 'e1 = 2, x = 1' },
    },
  ],
  refusals: [{ inputs: { equations: 'x^2 = 4' }, message: 'Couldn’t read' }],
});

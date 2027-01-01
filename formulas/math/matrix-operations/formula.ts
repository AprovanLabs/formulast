import { check, defineFormula, f } from 'formulast';
import { out, readMatrix, reduce, writeMatrix } from '../_shared/num';

type M = number[][];
const mul = (a: M, b: M): M =>
  a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0)));
const transpose = (a: M): M => a[0].map((_, j) => a.map((r) => r[j]));
const dims = (a: M) => `${a.length}×${a[0].length}`;

function read(text: string, field: string): M {
  const m = readMatrix(text, field);
  check(m.length <= 4 && m[0].length <= 4, 'Use a matrix of at most 4×4.', field);
  return m;
}

export default defineFormula({
  title: 'Matrix operations',
  summary:
    'Adds, multiplies, transposes, or inverts small matrices and finds the determinant and rank.',
  about:
    'Enter matrices up to 4×4 with one row per line and entries separated by spaces or commas. Fractions such as 1/3 are accepted. Matrix B is used only for adding, subtracting, and multiplying. The determinant, rank, and trace always describe matrix A. Inversion and the determinant need a square matrix, and a singular matrix (determinant zero) has no inverse.',
  tags: [
    'matrix calculator',
    'matrix multiplication',
    'inverse matrix',
    'determinant',
    'transpose',
    'rank',
    'rref',
    'linear algebra',
    'how to multiply matrices',
  ],
  equation: '(AB)ᵢⱼ = Σₖ Aᵢₖ Bₖⱼ\nA A⁻¹ = I\n(Aᵀ)ᵢⱼ = Aⱼᵢ',
  inputs: {
    operation: f.choice({
      label: 'Operation',
      default: 'multiply',
      options: {
        multiply: 'A × B',
        add: 'A + B',
        subtract: 'A − B',
        scale: 'k × A',
        power: 'A raised to k',
        transpose: 'Transpose of A',
        inverse: 'Inverse of A',
        rref: 'Row reduce A',
      },
    }),
    a: f.text({ label: 'Matrix A', multiline: true, maxLength: 600 }),
    b: f.optional(
      f.text({
        label: 'Matrix B',
        when: { operation: ['multiply', 'add', 'subtract'] },
        multiline: true,
        maxLength: 600,
      }),
    ),
    k: f.number({
      label: 'Scalar or power k',
      min: -1e9,
      max: 1e9,
      default: 2,
      when: { operation: ['scale', 'power'] },
      follows: {
        operation: {
          scale: { label: 'Scalar k' },
          power: { label: 'Power k', min: 0, max: 1000, step: 1 },
        },
      },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result', multiline: true }),
    size: f.text({ label: 'Size of result' }),
    determinant: f.optional(out('Determinant of A')),
    rank: f.integer({ label: 'Rank of A' }),
    trace: f.optional(out('Trace of A')),
    entries: f.list({ label: 'Result entries, row by row', of: out('Entry') }),
  },
  compute: ({ operation, a: ta, b: tb, k }) => {
    const A = read(ta, 'a');
    const n = A.length;
    const square = n === A[0].length;
    const { a: R, pivots, det } = reduce(A, A[0].length);
    const needSquare = () => check(square, `This needs a square matrix, and A is ${dims(A)}.`, 'a');
    let C: M;
    switch (operation) {
      case 'multiply':
      case 'add':
      case 'subtract': {
        check(tb !== null && tb.trim() !== '', 'Enter matrix B.', 'b');
        const B = read(tb, 'b');
        if (operation === 'multiply') {
          check(
            A[0].length === B.length,
            `A has ${A[0].length} columns, so B needs ${A[0].length} rows.`,
            'b',
          );
          C = mul(A, B);
        } else {
          check(dims(A) === dims(B), `A is ${dims(A)} and B is ${dims(B)}. They must match.`, 'b');
          const s = operation === 'add' ? 1 : -1;
          C = A.map((r, i) => r.map((v, j) => v + s * B[i][j]));
        }
        break;
      }
      case 'scale':
        C = A.map((r) => r.map((v) => v * k));
        break;
      case 'power': {
        needSquare();
        check(
          Number.isInteger(k) && k >= 0 && k <= 1000,
          'Use a whole-number power from 0 to 1000.',
          'k',
        );
        C = A.map((r, i) => r.map((_, j) => (i === j ? 1 : 0)));
        let base = A;
        for (let e = k; e > 0; e = Math.floor(e / 2)) {
          if (e % 2) C = mul(C, base);
          if (e > 1) base = mul(base, base);
        }
        check(
          C.flat().every(Number.isFinite),
          'The result is too large. Try a smaller power.',
          'k',
        );
        break;
      }
      case 'transpose':
        C = transpose(A);
        break;
      case 'inverse': {
        needSquare();
        check(pivots.length === n, 'A is singular, so it has no inverse.', 'a');
        const aug = A.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
        C = reduce(aug, n).a.map((r) => r.slice(n));
        break;
      }
      default:
        C = R;
    }
    return {
      result: writeMatrix(C),
      size: dims(C),
      determinant: square ? det : null,
      rank: pivots.length,
      trace: square ? A.reduce((s, r, i) => s + r[i], 0) : null,
      entries: C.flat(),
    };
  },
  examples: [
    {
      title: 'Multiplying 3×3 matrices',
      inputs: { a: '2 -1 0\n1 3 2\n0 1 4', b: '1 2 3\n0 1 4\n5 6 0' },
      outputs: { entries: [2, 3, 2, 11, 17, 15, 20, 25, 4], determinant: 24, rank: 3, trace: 9 },
    },
    {
      title: 'Inverting a 4×4 matrix',
      inputs: { operation: 'inverse', a: '4 3 2 1\n3 4 1 2\n1 0 5 2\n2 1 0 3' },
      outputs: {
        entries: [
          0.5, -0.4230769231, -0.1153846154, 0.1923076923, -0.25, 0.5, 0, -0.25, 0, 0.03846153846,
          0.1923076923, -0.1538461538, -0.25, 0.1153846154, 0.07692307692, 0.2884615385,
        ],
        determinant: 104,
      },
    },
    {
      title: 'Fibonacci by matrix power',
      inputs: { operation: 'power', a: '1 1\n1 0', k: 10 },
      outputs: { entries: [89, 55, 55, 34], determinant: -1 },
    },
    {
      title: 'Transposing a rectangle',
      inputs: { operation: 'transpose', a: '1, 2, 3; 4, 5, 6' },
      outputs: { entries: [1, 4, 2, 5, 3, 6], size: '3×2', determinant: null },
    },
    {
      title: 'Rank-deficient matrix',
      inputs: { operation: 'rref', a: '1 2 3\n2 4 6\n1 0 1' },
      outputs: { rank: 2, determinant: 0, entries: [1, 0, 1, 0, 1, 1, 0, 0, 0] },
    },
    {
      title: 'Subtracting',
      inputs: { operation: 'subtract', a: '5 7\n1/2 3', b: '1 2\n1/4 3' },
      outputs: { entries: [4, 5, 0.25, 0] },
    },
    {
      title: 'Scaling by k',
      inputs: { operation: 'scale', a: '1 -2\n3 0.5', k: 4 },
      outputs: { entries: [4, -8, 12, 2] },
    },
  ],
  refusals: [
    { inputs: { operation: 'inverse', a: '1 2\n2 4' }, message: 'singular' },
    { inputs: { a: '1 2 3', b: '1 2' }, message: 'needs 3 rows' },
  ],
});

import { check, defineFormula, f } from 'formulast';
import { complex, out, readMatrix, scaleOf, show } from '../_shared/num';
import { eigen } from './eigen';

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';

export default defineFormula({
  title: 'Eigenvalues and eigenvectors',
  summary:
    'Finds every eigenvalue and eigenvector of a square matrix up to 10 × 10, including complex ones.',
  about:
    'An eigenvector v of a matrix A keeps its direction when multiplied by A and is scaled by its eigenvalue λ. Enter one row per line. Symmetric matrices are solved with the QL method and others with the QR method after reduction to Hessenberg form. Eigenvalues are listed from the largest real part down. Each eigenvector has length 1, with its largest component made real and positive; any nonzero multiple is equally valid. When an eigenvalue repeats, the vectors for it are one choice among many, and a defective matrix has fewer independent vectors than its size.',
  tags: [
    'eigenvalues',
    'eigenvectors',
    'eigendecomposition',
    'characteristic polynomial',
    'linear algebra',
    'matrix',
    'spectral radius',
    'diagonalization',
    'how to find eigenvalues',
  ],
  equation: 'A v = λ v\ndet(A − λI) = 0\nΣ λᵢ = trace(A); Π λᵢ = det(A)',
  sources: [
    { title: 'B. T. Smith et al., Matrix Eigensystem Routines – EISPACK Guide, 2nd ed. (1976)' },
    { title: 'G. H. Golub and C. F. Van Loan, Matrix Computations, 4th ed. (2013), chapters 7–8' },
  ],
  inputs: {
    matrix: f.text({
      label: 'Matrix',
      help: 'One row per line, entries separated by spaces or commas. Fractions like 1/2 work.',
      multiline: true,
      maxLength: 3000,
    }),
  },
  outputs: {
    eigenvalues: f.text({ label: 'Eigenvalues' }),
    pairs: f.table({
      label: 'Eigenvalues and eigenvectors',
      columns: {
        value: f.text({ label: 'Eigenvalue' }),
        real: out('Real'),
        imaginary: out('Imaginary'),
        vector: f.text({ label: 'Eigenvector' }),
      },
    }),
    polynomial: f.text({ label: 'Characteristic polynomial' }),
    trace: out('Trace'),
    determinant: out('Determinant'),
    radius: out('Spectral radius', 'The largest magnitude of any eigenvalue.'),
    kind: f.text({ label: 'Matrix type' }),
  },
  compute: ({ matrix }) => {
    const A = readMatrix(matrix, 'matrix');
    const n = A.length;
    check(
      n === A[0].length,
      `The matrix must be square; this one is ${n} × ${A[0].length}.`,
      'matrix',
    );
    check(n <= 10, 'Use a matrix of at most 10 × 10.', 'matrix');
    const S = scaleOf(A) || 1;
    const { d, e, V, symmetric } = eigen(A.map((r) => r.map((v) => v / S)));
    const dust = (x: number, s: number) => (Math.abs(x) < 1e-12 * s ? 0 : x);
    const big = Math.max(1e-300, ...d.map((v, i) => Math.hypot(v, e[i])));
    const list = d.map((re, j) => {
      const im = e[j];
      let vr: number[];
      let vi: number[];
      if (im === 0) {
        vr = V.map((r) => r[j]);
        vi = vr.map(() => 0);
      } else {
        const c = im > 0 ? j : j - 1;
        const sg = im > 0 ? 1 : -1;
        vr = V.map((r) => r[c]);
        vi = V.map((r) => sg * r[c + 1]);
      }
      const len = Math.hypot(...vr, ...vi) || 1;
      let top = 0;
      for (let i = 1; i < n; i++)
        if (Math.hypot(vr[i], vi[i]) > Math.hypot(vr[top], vi[top]) + 1e-9 * len) top = i;
      const m = Math.hypot(vr[top], vi[top]) || 1;
      const [cr, ci] = [vr[top] / m, -vi[top] / m];
      const vec = vr.map((a, i) => {
        const b = vi[i];
        return complex(dust((a * cr - b * ci) / len, 100), dust((a * ci + b * cr) / len, 100));
      });
      return { re: dust(re, big) * S, im: dust(im, big) * S, vec };
    });
    const tol = 1e-10 * big * S;
    list.sort((a, b) => (Math.abs(a.re - b.re) > tol ? b.re - a.re : b.im - a.im));

    // Characteristic polynomial by Faddeev–LeVerrier on the scaled matrix.
    const M = A.map((r) => r.map((v) => v / S));
    let W = M.map((r) => r.map(() => 0));
    const co = [1];
    for (let k = 1; k <= n; k++) {
      const B = W.map((r, i) => r.map((v, j) => v + (i === j ? co[k - 1] : 0)));
      W = M.map((r) => B[0].map((_, j) => r.reduce((s, v, t) => s + v * B[t][j], 0)));
      co.push(-W.reduce((s, r, i) => s + r[i], 0) / k);
    }
    let poly = '';
    co.forEach((c, k) => {
      const p = n - k;
      const v = dust(c, (big * 2) ** k) * S ** k;
      if (v === 0) return;
      const mag = show(Math.abs(v), 8);
      const term =
        p === 0
          ? mag
          : (mag === '1' ? '' : mag) +
            'λ' +
            (p > 1 ? [...String(p)].map((ch) => SUP[+ch]).join('') : '');
      poly += poly ? (v < 0 ? ' - ' : ' + ') + term : (v < 0 ? '-' : '') + term;
    });
    const det = (n % 2 ? -1 : 1) * dust(co[n], (big * 2) ** n) * S ** n;
    const trace = dust(
      A.reduce((s, r, i) => s + r[i], 0),
      S,
    );
    return {
      eigenvalues: list.map((x) => complex(x.re, x.im)).join(', '),
      pairs: list.map((x) => ({
        value: complex(x.re, x.im),
        real: x.re,
        imaginary: x.im,
        vector: `(${x.vec.join(', ')})`,
      })),
      polynomial: poly,
      trace: trace || 0,
      determinant: det || 0,
      radius: Math.max(...list.map((x) => Math.hypot(x.re, x.im))),
      kind: symmetric ? 'Symmetric' : 'Nonsymmetric',
    };
  },
  examples: [
    {
      title: 'Symmetric 2 × 2',
      inputs: { matrix: '2 1\n1 2' },
      outputs: {
        pairs: [
          { real: 3, imaginary: 0 },
          { real: 1, imaginary: 0 },
        ],
        trace: 4,
        determinant: 3,
        radius: 3,
        eigenvalues: '3, 1',
        polynomial: 'λ² - 4λ + 3',
      },
    },
    {
      title: 'Nonsymmetric 3 × 3',
      inputs: { matrix: '4 1 2\n0 3 1\n1 0 5' },
      outputs: {
        pairs: [
          { real: 6.103803403, imaginary: 0 },
          { real: 2.948098299, imaginary: 0.5652358517 },
          { real: 2.948098299, imaginary: -0.5652358517 },
        ],
        trace: 12,
        determinant: 55,
        radius: 6.103803403,
      },
    },
    {
      title: 'Complex pair from a rotation',
      inputs: { matrix: '1 -2\n2 1' },
      outputs: {
        pairs: [
          { real: 1, imaginary: 2 },
          { real: 1, imaginary: -2 },
        ],
        trace: 2,
        determinant: 5,
        radius: 2.236067977,
      },
    },
    {
      title: 'Covariance matrix',
      inputs: { matrix: '4 2 0.6\n2 3 0.4\n0.6 0.4 1' },
      outputs: {
        pairs: [
          { real: 5.672241421, imaginary: 0 },
          { real: 1.443564166, imaginary: 0 },
          { real: 0.8841944129, imaginary: 0 },
        ],
        trace: 8,
        determinant: 7.24,
        radius: 5.672241421,
      },
    },
  ],
  refusals: [{ inputs: { matrix: '1 2 3\n4 5 6' }, message: 'square' }],
});

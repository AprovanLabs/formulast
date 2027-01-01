import { run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const text = (n: number, at: (i: number, j: number) => number) =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => at(i, j)).join(' ')).join(
    '\n',
  );
const correlation = (n: number, r: number) => text(n, (i, j) => (i === j ? 1 : r));
const diagonal = (d: number[]) => text(d.length, (i, j) => (i === j ? d[i] : 0));

/** Coefficients of a written polynomial, highest power first. */
function coefficients(poly: string, n: number) {
  const co = new Array<number>(n + 1).fill(0);
  for (const term of poly.replace(/ ([+-]) /g, ' $1').split(' ')) {
    const [m, p] = term.split('λ');
    const power =
      p === undefined ? 0 : p ? [...p].reduce((s, ch) => s * 10 + '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(ch), 0) : 1;
    co[n - power] = Number(['', '+', '-'].includes(m) ? `${m}1` : m);
  }
  return co;
}

const near = (got: number, want: number, rel = 1e-7) =>
  expect(Math.abs(got - want)).toBeLessThanOrEqual(rel * Math.abs(want));

it('keeps the determinant of matrices with one dominant eigenvalue', () => {
  near(run(formula, { matrix: correlation(10, 0.5) }).determinant, 0.0107421875, 1e-10);
  near(run(formula, { matrix: correlation(8, 0.75) }).determinant, 0.0003814697265625, 1e-10);
  near(run(formula, { matrix: diagonal([10, 1, 1, 1, 1, 1, 1, 1, 1, 1]) }).determinant, 10, 1e-10);
  near(
    run(formula, { matrix: diagonal([1e6, -1, 1, 1, 1, 1, 1, 1, 1, 1]) }).determinant,
    -1e6,
    1e-8,
  );
});

it('keeps every coefficient of the characteristic polynomial', () => {
  // Exact coefficients of (λ − 5.5)(λ − 0.5)⁹.
  const want = [
    1, -10, 33.75, -60, 65.625, -47.25, 22.96875, -7.5, 1.58203125, -0.1953125, 0.0107421875,
  ];
  const got = coefficients(run(formula, { matrix: correlation(10, 0.5) }).polynomial, 10);
  for (const [k, w] of want.entries()) near(got[k], w);

  // (λ − 9.91)(λ − 0.01)⁹, where the recurrence on traces loses all precision.
  const tight = [
    1, -10, 0.8955, -0.03576, 8.337e-4, -1.24992e-5, 1.2495e-7, -8.328e-10, 3.5685e-12, -8.92e-15,
    9.91e-18,
  ];
  const r = run(formula, { matrix: correlation(10, 0.99) });
  const co = coefficients(r.polynomial, 10);
  for (const [k, w] of tight.entries()) near(co[k], w, 1e-6);
  near(r.determinant, 9.91e-18, 1e-9);
});

it('reports zero for singular matrices and cancelling terms', () => {
  const r = run(formula, { matrix: '1 2 3\n4 5 6\n7 8 9' });
  expect(r.determinant).toBe(0);
  expect(r.polynomial).toBe('λ³ - 15λ² - 18λ');
  expect(run(formula, { matrix: '0 -1\n1 0' }).polynomial).toBe('λ² + 1');
  expect(run(formula, { matrix: '0.1 0.2\n0.3 0.6' }).determinant).toBe(0);
  expect(run(formula, { matrix: '0 0\n0 0' })).toMatchObject({ determinant: 0, polynomial: 'λ²' });
  const ones = run(formula, { matrix: correlation(10, 1) });
  expect(ones).toMatchObject({ determinant: 0, polynomial: 'λ¹⁰ - 10λ⁹' });
});

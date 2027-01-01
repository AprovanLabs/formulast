import { check, defineFormula, f } from 'formulast';
import {
  addP,
  coeffList,
  deg,
  divP,
  evalP,
  gcdZ,
  mulP,
  polyField,
  polyText,
  primitive,
  qText,
  readPoly,
  readQ,
  zText,
} from '../_shared/polynomial';

export default defineFormula({
  title: 'Polynomial arithmetic',
  summary:
    'Adds, subtracts, multiplies, and divides two polynomials, giving exact fractions throughout.',
  about:
    'Enter each polynomial as its coefficients from the highest power down, writing 0 for any missing term. Every operation is worked out at once, and the one you pick leads. Division is A ÷ B by long division, so A equals B times the quotient plus the remainder. Results keep exact fractions, which avoids rounding drift in the quotient. The greatest common divisor is shown with whole-number coefficients. Add a value of x to evaluate both polynomials there.',
  tags: [
    'polynomial division',
    'polynomial multiplication',
    'long division',
    'synthetic division',
    'quotient and remainder',
    'multiply polynomials',
    'polynomial gcd',
    'algebra',
    'how to divide polynomials',
  ],
  equation: 'product: cₖ = Σ aᵢ bₖ₋ᵢ\ndivision: A(x) = B(x) · Q(x) + R(x), with deg R < deg B',
  sources: [
    {
      title: 'OpenStax College Algebra 2e, 5.4 Dividing Polynomials',
      url: 'https://openstax.org/books/college-algebra-2e/pages/5-4-dividing-polynomials',
    },
  ],
  inputs: {
    a: polyField('Polynomial A', 20),
    b: polyField('Polynomial B', 20),
    operation: f.choice({
      label: 'Show first',
      default: 'product',
      options: { product: 'A × B', sum: 'A + B', difference: 'A − B', quotient: 'A ÷ B' },
    }),
    x: f.optional(
      f.text({ label: 'Evaluate at x', help: 'Optional. A number or fraction.', maxLength: 30 }),
    ),
  },
  headline: {
    operation: { product: 'product', sum: 'sum', difference: 'difference', quotient: 'quotient' },
  },
  outputs: {
    product: f.text({ label: 'Product A × B' }),
    sum: f.text({ label: 'Sum A + B' }),
    difference: f.text({ label: 'Difference A − B' }),
    quotient: f.text({ label: 'Quotient A ÷ B' }),
    remainder: f.text({ label: 'Remainder' }),
    gcd: f.text({ label: 'Greatest common divisor' }),
    polynomialA: f.text({ label: 'A(x)' }),
    polynomialB: f.text({ label: 'B(x)' }),
    valueA: f.optional(f.text({ label: 'A at x' })),
    valueB: f.optional(f.text({ label: 'B at x' })),
    coefficients: f.table({
      label: 'Coefficients, highest power first',
      columns: { result: f.text({ label: 'Result' }), list: f.text({ label: 'Coefficients' }) },
    }),
  },
  compute: ({ a, b, x }) => {
    const A = readPoly(a, 'a', 20);
    const B = readPoly(b, 'b', 20);
    check(deg(B) >= 0, 'Polynomial B can’t be 0, because A is divided by it.', 'b');
    const S = addP(A, B);
    const D = addP(A, B, -1);
    const M = mulP(A, B);
    const [Q, R] = divP(A, B);
    const point = x === null || !x.trim() ? null : readQ(x, 'x');
    return {
      product: polyText(M),
      sum: polyText(S),
      difference: polyText(D),
      quotient: polyText(Q),
      remainder: polyText(R),
      gcd: zText(gcdZ(primitive(A).z, primitive(B).z)),
      polynomialA: polyText(A),
      polynomialB: polyText(B),
      valueA: point && qText(evalP(A, point)),
      valueB: point && qText(evalP(B, point)),
      coefficients: [
        { result: 'Product', list: coeffList(M) },
        { result: 'Sum', list: coeffList(S) },
        { result: 'Difference', list: coeffList(D) },
        { result: 'Quotient', list: coeffList(Q) },
        { result: 'Remainder', list: coeffList(R) },
      ],
    };
  },
  examples: [
    {
      title: 'Multiplying two binomials',
      inputs: { a: '2, 3', b: '1, -5' },
      outputs: {
        product: '2x² - 7x - 15',
        sum: '3x - 2',
        difference: 'x + 8',
        quotient: '2',
        remainder: '13',
      },
    },
    {
      title: 'Long division with a remainder',
      inputs: { a: '2, -3, 4, 5', b: '1, -2', operation: 'quotient', x: '3' },
      outputs: { quotient: '2x² + x + 6', remainder: '17', valueA: '44', valueB: '1' },
    },
    {
      title: 'Fractional quotient',
      inputs: { a: '1, 0, 1', b: '2, 1', operation: 'quotient' },
      outputs: { quotient: '(1/2)x - 1/4', remainder: '5/4' },
    },
    {
      title: 'Shared factor',
      inputs: { a: '1, 0, -4', b: '1, 4, 4', operation: 'sum' },
      outputs: { sum: '2x² + 4x', gcd: 'x + 2', product: 'x⁴ + 4x³ - 16x - 16' },
    },
    {
      title: 'Subtracting',
      inputs: { a: '3, 1, 0', b: '1, 1, 2', operation: 'difference' },
      outputs: { difference: '2x² - 2' },
    },
  ],
  refusals: [{ inputs: { a: '1, 2', b: '0' }, message: 'can’t be 0' }],
});

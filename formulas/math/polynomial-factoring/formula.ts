import { check, defineFormula, f } from 'formulast';
import { factorText, factorZ, productText } from '../_shared/factoring';
import { abs } from '../_shared/num';
import {
  cmp,
  deg,
  polyField,
  polyText,
  primitive,
  q,
  qText,
  readPoly,
} from '../_shared/polynomial';

export default defineFormula({
  title: 'Polynomial factoring',
  summary: 'Factors a polynomial completely over the integers and lists its rational roots.',
  about:
    'Enter the coefficients from the highest power down, writing 0 for any missing term. The result pulls out the greatest common factor and then splits what remains into factors with whole-number coefficients that can’t be broken down further. That includes quadratic and higher factors with no rational roots, such as the two halves of x⁴ + 4. Fractions and decimals are allowed and are cleared first. The method factors the polynomial modulo a prime, lifts those factors to full precision, and recombines them, as computer algebra systems do. Degree 10 is the limit.',
  tags: [
    'factoring',
    'factor polynomial',
    'factor trinomial',
    'rational roots',
    'rational root theorem',
    'greatest common factor',
    'irreducible',
    'algebra',
    'how do i factor this',
  ],
  equation:
    'f(x) = c · g₁(x)^m₁ · g₂(x)^m₂ · …\nany rational root p/q has p dividing the constant term and q dividing the leading coefficient',
  sources: [
    {
      title:
        'J. von zur Gathen and J. Gerhard, Modern Computer Algebra, 3rd ed. (2013), chapters 14–15',
    },
    {
      title: 'OpenStax College Algebra 2e, 1.5 Factoring Polynomials',
      url: 'https://openstax.org/books/college-algebra-2e/pages/1-5-factoring-polynomials',
    },
  ],
  inputs: { coefficients: polyField('Coefficients', 10) },
  outputs: {
    factored: f.text({ label: 'Factored form' }),
    polynomial: f.text({ label: 'Polynomial' }),
    common: f.text({ label: 'Common factor' }),
    roots: f.text({ label: 'Rational roots' }),
    status: f.text({ label: 'Result' }),
    degree: f.integer({ label: 'Degree' }),
    factors: f.table({
      label: 'Factors',
      columns: {
        factor: f.text({ label: 'Factor' }),
        degree: f.integer({ label: 'Degree' }),
        times: f.integer({ label: 'Multiplicity' }),
      },
    }),
  },
  compute: ({ coefficients }) => {
    const p = readPoly(coefficients, 'coefficients', 10);
    check(
      deg(p) >= 1,
      'Enter at least two coefficients, starting with a nonzero one.',
      'coefficients',
    );
    const { c, z } = primitive(p);
    check(
      z.every((v) => abs(v) <= 1000000n),
      'After clearing fractions and common factors, keep each coefficient within ±1,000,000.',
      'coefficients',
    );
    const fs = factorZ(z);
    const roots = fs
      .filter((x) => deg(x.z) === 1)
      .map((x) => ({ r: q(-x.z[0], x.z[1]), m: x.m }))
      .sort((a, b) => cmp(a.r, b.r));
    const count = fs.reduce((s, x) => s + x.m, 0);
    return {
      factored: productText(c, fs),
      polynomial: polyText(p),
      common: qText(c),
      roots: roots.length
        ? roots.map((x) => qText(x.r) + (x.m > 1 ? ` (×${x.m})` : '')).join(', ')
        : 'None',
      status:
        count > 1
          ? `Split into ${count} factors`
          : deg(p) === 1
            ? 'Already linear'
            : 'Irreducible over the integers',
      degree: deg(p),
      factors: fs.map((x) => ({
        factor: factorText({ z: x.z, m: 1 }, true),
        degree: deg(x.z),
        times: x.m,
      })),
    };
  },
  examples: [
    {
      title: 'Trinomial with a common factor',
      inputs: { coefficients: '6, 10, -4' },
      outputs: { factored: '2(x + 2)(3x - 1)', roots: '-2, 1/3', common: '2' },
    },
    {
      title: 'Cubic with three roots',
      inputs: { coefficients: '1, -6, 11, -6' },
      outputs: { factored: '(x - 3)(x - 2)(x - 1)', roots: '1, 2, 3' },
    },
    {
      title: 'Repeated root and a power of x',
      inputs: { coefficients: '1, 2, 1, 0, 0' },
      outputs: { factored: 'x²(x + 1)²', roots: '-1 (×2), 0 (×2)' },
    },
    {
      title: 'No rational roots',
      inputs: { coefficients: '1, 0, 0, 0, 4' },
      outputs: { factored: '(x² - 2x + 2)(x² + 2x + 2)', roots: 'None' },
    },
    {
      title: 'Irreducible quartic',
      inputs: { coefficients: '1, 0, 0, 0, 1' },
      outputs: { factored: 'x⁴ + 1', status: 'Irreducible over the integers' },
    },
    {
      title: 'Fractional coefficients',
      inputs: { coefficients: '-1/2, 0, 9/2' },
      outputs: { factored: '(-1/2)(x - 3)(x + 3)', roots: '-3, 3' },
    },
  ],
  refusals: [{ inputs: { coefficients: '5' }, message: 'at least two' }],
});

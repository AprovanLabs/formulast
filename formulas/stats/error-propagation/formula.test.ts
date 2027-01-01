import { refusal, run } from 'formulast/test';
import { expect, it } from 'vitest';
import formula from './formula';

const quantities = [
  { name: 'a', value: 2.5, u: 0.1 },
  { name: 'b', value: 0.6, u: 0.03 },
  { name: 'c', value: -1.7, u: 0.2 },
];
const near = (got: number, want: number) =>
  expect(Math.abs(got - want)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(want)));

// [expression, value, standard uncertainty] from the Python uncertainties package.
const cases: [string, number, number][] = [
  ['a+b-c', 4.8, 0.22561028345356957],
  ['a*b/c', -0.8823529411764706, 0.11818533991855597],
  ['-a^2', -6.25, 0.5],
  ['a^b', 1.7328621078878659, 0.06323474384349308],
  ['pow(a,b)', 1.7328621078878659, 0.06323474384349308],
  ['c^3', -4.912999999999999, 1.7339999999999998],
  ['a-a/2+a*a', 7.5, 0.55],
  ['sqrt(a)+cbrt(c)', 0.3876556381568528, 0.05648491279937675],
  ['exp(b)*ln(a)', 1.669590569171477, 0.08843622831271232],
  ['log(a)+log10(b)+log2(a)', 1.4980193539430435, 0.0781567189204091],
  ['log(a,b+2)', 0.9589531728192381, 0.04343451690103282],
  ['sin(a)+cos(b)+tan(b)', 2.107944567355327, 0.08457440787963341],
  ['asin(b)+acos(b/2)+atan(c)', 0.8705325220366926, 0.055835199850500394],
  ['atan2(c,a)', -0.5971766580926775, 0.057780069700266494],
  ['sinh(b)+cosh(a)+tanh(c)', 5.833533991208828, 0.6065802802098555],
  ['abs(c)*hypot(a,b,c)', 5.239751902523629, 0.8157686307693919],
  ['sum(a,b,c)+avg(a,b,c)+mean(a,c)', 2.266666666666667, 0.4118926505238417],
  ['stdev(a,b,c)', 2.103172207246314, 0.11380043965341356],
  ['max(a,b,c)-min(a,b,c)', 4.2, 0.223606797749979],
  ['median(a,b,c)', 0.6, 0.03],
  ['median(a,b,c,1)', 0.8, 0.015],
  ['clamp(a,0,b)', 0.6, 0.03],
  ['a+10%', 2.75, 0.11000000000000001],
  ['a + b%', 2.515, 0.10060279568679989],
  ['a % 0.7', 0.40000000000000013, 0.1],
  ['mod(c,0.5)', 0.30000000000000004, 0.2],
  ['if(a>1, a*b, c)', 1.5, 0.09604686356149274],
  ['floor(a)+b', 2.6, 0.03],
  ['a*1e-3/ (1+b)', 0.0015624999999999999, 6.902576971512613e-5],
];
const inDegrees: [string, number, number][] = [
  ['sin(a*20)+cos(c*30)+tan(b*50)', 1.9727151033584414, 0.09135113007305952],
  ['asin(b)+acos(b)+atan(c)+atan2(c,a)', -3.7501572129775234, 6.17282585840186],
];

it.each(cases)('propagates through %s', (expression, y, u) => {
  const o = run(formula, { expression, quantities });
  near(o.value, y);
  near(o.standard, u);
  near(o.expanded, 2 * u);
});
it.each(inDegrees)('propagates through %s in degrees', (expression, y, u) => {
  const o = run(formula, { expression, quantities, degrees: true });
  near(o.value, y);
  near(o.standard, u);
});
it('includes correlations', () => {
  const correlations = [
    { a: 'a', b: 'b', r: 0.5 },
    { a: 'c', b: 'b', r: -0.4 },
  ];
  near(
    run(formula, { expression: 'a*b+c/a', quantities, correlations }).standard,
    0.14618084689862768,
  );
});
it('cancels a fully correlated difference', () => {
  const two = [
    { name: 'x', value: 5, u: 0.1 },
    { name: 'y', value: 3, u: 0.1 },
  ];
  expect(
    run(formula, { expression: 'x - y', quantities: two, correlations: [{ a: 'x', b: 'y', r: 1 }] })
      .standard,
  ).toBe(0);
  expect(run(formula, { expression: 'x - x', quantities: two }).standard).toBe(0);
});
it('warns about nonlinearity and unused inputs', () => {
  expect(
    run(formula, { expression: 'x^2', quantities: [{ name: 'x', value: 0, u: 1 }] }).warning,
  ).toContain('nonlinear');
  expect(run(formula, { expression: 'a', quantities }).warning).toContain('b, c');
});
it('formats very large and very small results', () => {
  const at = (value: number, u: number) =>
    run(formula, { expression: 'x', quantities: [{ name: 'x', value, u }], k: 1 }).reported;
  expect(at(123456, 789)).toBe('123,460 ± 790 (k = 1)');
  expect(at(1.6e-19, 0.02e-19)).toBe('(1.600 ± 0.020)e-19 (k = 1)');
});
it('accepts names found on ordinary objects', () => {
  expect(
    run(formula, { expression: 'toString * 2', quantities: [{ name: 'toString', value: 3, u: 1 }] })
      .standard,
  ).toBe(2);
});
it('refuses bad input', () => {
  const no = (x: object) => refusal(formula, { expression: 'a', quantities, ...x } as any);
  expect(no({ quantities: [quantities[0], quantities[0]] })).toContain('twice');
  expect(no({ quantities: [{ name: '__proto__', value: 1, u: 1 }] })).toContain("can't be used");
  expect(no({ quantities: [{ name: '2x', value: 1, u: 1 }] })).toContain('name');
  expect(no({ expression: 'a / 0' })).toContain('no finite result');
  expect(no({ expression: 'c ^ b' })).toContain('no finite');
  expect(no({ correlations: [{ a: 'a', b: 'z', r: 0 }] })).toContain('not one of');
  expect(
    no({
      correlations: [
        { a: 'a', b: 'b', r: 0.9 },
        { a: 'b', b: 'c', r: 0.9 },
        { a: 'a', b: 'c', r: -0.9 },
      ],
    }),
  ).toContain('contradict');
});

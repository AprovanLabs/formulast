import { check, defineFormula, f } from 'formulast';
import { finite } from '../_shared/num';

const log = (x: number, b: number) => {
  const v = b === 10 ? Math.log10(x) : b === 2 ? Math.log2(x) : Math.log(x) / Math.log(b);
  const r = Math.round(v);
  return Math.abs(v - r) < 1e-12 && b ** r === x ? r : v;
};

const ofResult = (name: string) =>
  f.number({
    label: `${name} of x`,
    follows: { mode: { antilog: { label: `${name} of the result` } } },
  });

export default defineFormula({
  title: 'Logarithm',
  summary: 'Computes the logarithm of a number in any base, or its antilog.',
  about:
    'A logarithm answers “to what power must the base be raised to get this number?” Common choices are base 10 for orders of magnitude, base 2 for bits and doublings, and e for continuous growth. The number must be positive and the base positive and different from 1. In antilog mode the input is the exponent and the result is base raised to it.',
  tags: [
    'log',
    'ln',
    'natural log',
    'log2',
    'log10',
    'antilog',
    'change of base',
    'exponent',
    'how to find log base n',
  ],
  equation: 'log_b(x) = ln x ÷ ln b\nantilog = bʸ',
  inputs: {
    mode: f.choice({
      label: 'Compute',
      default: 'log',
      options: { log: 'Logarithm', antilog: 'Antilogarithm' },
    }),
    x: f.number({
      label: 'Number',
      min: -1e300,
      max: 1e300,
      follows: { mode: { antilog: { label: 'Exponent' } } },
    }),
    base: f.choice({
      label: 'Base',
      default: 'ten',
      options: {
        ten: '10 (common log)',
        e: 'e (natural log)',
        two: '2 (binary log)',
      },
    }),
    customBase: f.optional(
      f.number({
        label: 'Custom base',
        help: 'When filled in, this replaces the base chosen above.',
        min: 1e-300,
        max: 1e300,
      }),
    ),
  },
  outputs: {
    result: f.number({
      label: 'Result',
      follows: { mode: { log: { label: 'Logarithm' }, antilog: { label: 'Antilogarithm' } } },
    }),
    expression: f.text({ label: 'Expression' }),
    ln: ofResult('ln'),
    log10: ofResult('log₁₀'),
    log2: ofResult('log₂'),
  },
  compute: ({ mode, x, base, customBase }) => {
    let b = base === 'ten' ? 10 : base === 'e' ? Math.E : 2;
    const natural = base === 'e' && customBase === null;
    if (customBase !== null) {
      check(customBase !== 1, 'The base can’t be 1.', 'customBase');
      b = customBase;
    }
    const name = natural ? 'e' : String(b);
    let v: number;
    let result: number;
    let expression: string;
    if (mode === 'log') {
      check(x > 0, 'The logarithm needs a number above zero.', 'x');
      v = x;
      result = log(x, b);
      expression = natural ? `ln(${x})` : `log base ${name} of ${x}`;
    } else {
      result = finite(b ** x, 'x');
      check(result > 0, 'The result is too small to represent.', 'x');
      v = result;
      expression = `${name}^${x}`;
    }
    return { result, expression, ln: Math.log(v), log10: Math.log10(v), log2: Math.log2(v) };
  },
  examples: [
    {
      title: 'Common log of 500',
      inputs: { x: 500 },
      outputs: { result: 2.698970004, ln: 6.214608098, log2: 8.965784285 },
    },
    {
      title: 'Bits needed for 1,024 values',
      inputs: { x: 1024, base: 'two' },
      outputs: { result: 10 },
    },
    {
      title: 'Custom base 3',
      inputs: { x: 81, customBase: 3 },
      outputs: { result: 4 },
    },
    {
      title: 'Natural antilog',
      inputs: { mode: 'antilog', x: 2, base: 'e' },
      outputs: { result: 7.389056099, ln: 2 },
    },
    {
      title: 'Custom base over natural log',
      inputs: { x: 125, base: 'e', customBase: 5 },
      outputs: { result: 3, expression: 'log base 5 of 125' },
    },
  ],
  refusals: [
    { inputs: { x: 0 }, message: 'above zero' },
    { inputs: { x: 5, customBase: 1 }, message: 'can’t be 1' },
  ],
});

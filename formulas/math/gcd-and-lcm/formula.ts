import { defineFormula, f, gcd } from 'formulast';
import { bgcd } from '../_shared/num';
import { divisorsOf, factorize } from '../_shared/primes';

export default defineFormula({
  title: 'GCD and LCM',
  summary:
    'Finds the greatest common divisor and least common multiple of two or more whole numbers.',
  about:
    'The greatest common divisor is the largest whole number that divides all of them evenly, useful for reducing fractions or splitting things into equal groups. The least common multiple is the smallest number they all divide into, useful for common denominators and for finding when repeating cycles line up. Signs are ignored. The LCM is computed exactly, however long it gets.',
  tags: [
    'gcd',
    'lcm',
    'gcf',
    'hcf',
    'greatest common factor',
    'least common multiple',
    'euclid',
    'common denominator',
    'coprime',
    'what is the lcm of two numbers',
  ],
  equation: 'gcd(a, b) = gcd(b, a mod b)\nlcm(a, b) = |a × b| ÷ gcd(a, b)',
  inputs: {
    numbers: f.list({
      label: 'Whole numbers',
      of: f.integer({ label: 'Number', min: -1e12, max: 1e12 }),
      min: 2,
      max: 20,
    }),
  },
  outputs: {
    gcd: f.integer({ label: 'Greatest common divisor' }),
    lcm: f.text({ label: 'Least common multiple' }),
    coprime: f.boolean({ label: 'Coprime as a group' }),
    ratio: f.text({ label: 'Simplified ratio' }),
    commonDivisors: f.list({
      label: 'Common divisors',
      help: 'Up to the first 200.',
      of: f.integer({ label: 'Divisor' }),
    }),
  },
  compute: ({ numbers }) => {
    const g = numbers.reduce((a, b) => gcd(a, b), 0);
    let l = 1n;
    for (const n of numbers) {
      const b = BigInt(Math.abs(n));
      l = l === 0n || b === 0n ? 0n : (l / bgcd(l, b)) * b;
    }
    return {
      gcd: g,
      lcm: `${l}`,
      coprime: g === 1,
      ratio: numbers.map((n) => (g ? n / g : 0)).join(' : '),
      commonDivisors: g ? divisorsOf(factorize(BigInt(g))!).map(Number) : [],
    };
  },
  examples: [
    {
      title: 'Three numbers',
      inputs: { numbers: [24, 36, 60] },
      outputs: { gcd: 12, lcm: '360', ratio: '2 : 3 : 5', commonDivisors: [1, 2, 3, 4, 6, 12] },
    },
    {
      title: 'Coprime pair',
      inputs: { numbers: [17, 31] },
      outputs: { gcd: 1, lcm: '527', coprime: true },
    },
    {
      title: 'An LCM beyond ordinary precision',
      inputs: { numbers: [999999999989, 999999999961] },
      outputs: { gcd: 1, lcm: '999999999950000000000429' },
    },
    { title: 'With zero', inputs: { numbers: [0, -8] }, outputs: { gcd: 8, lcm: '0' } },
  ],
});

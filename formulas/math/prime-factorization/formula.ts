import { check, defineFormula, f } from 'formulast';
import { readInt } from '../_shared/num';
import { divisorsOf, factorize, isPrime } from '../_shared/primes';

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (e: number) => (e === 1 ? '' : [...String(e)].map((d) => SUP[Number(d)]).join(''));

export default defineFormula({
  title: 'Prime factorization',
  summary: 'Breaks a whole number into its prime factors and lists its divisors.',
  about:
    'Every whole number above 1 is a unique product of primes. Enter a number up to 18 digits to see that product, whether the number is itself prime, and facts that follow from the factors: how many divisors it has, their sum, and Euler’s totient, the count of smaller numbers sharing no factor with it. Primality uses a deterministic Miller–Rabin test and factoring uses Pollard’s rho method. The rare very hard semiprime near the upper limit may be declined.',
  tags: [
    'prime factors',
    'factor tree',
    'is prime',
    'divisors',
    'factorization',
    'euler totient',
    'number theory',
    'is this number prime',
  ],
  equation:
    'n = p₁^a₁ × p₂^a₂ × …\nnumber of divisors = (a₁ + 1)(a₂ + 1)…\nφ(n) = n (1 − 1/p₁)(1 − 1/p₂)…',
  sources: [
    { title: 'R. P. Brent, An improved Monte Carlo factorization algorithm, BIT 20 (1980)' },
    {
      title:
        'J. Sorenson and J. Webster, Strong pseudoprimes to twelve prime bases, Math. Comp. 86 (2017)',
    },
  ],
  inputs: {
    n: f.text({ label: 'Whole number', maxLength: 30 }),
  },
  outputs: {
    factors: f.text({ label: 'Prime factorization' }),
    prime: f.boolean({ label: 'Is prime' }),
    divisorCount: f.integer({ label: 'Number of divisors' }),
    divisorSum: f.text({ label: 'Sum of divisors' }),
    totient: f.text({ label: 'Euler’s totient φ(n)' }),
    nextPrime: f.text({ label: 'Next prime' }),
    divisors: f.list({
      label: 'Divisors',
      help: 'The smallest 200.',
      of: f.text({ label: 'Divisor' }),
    }),
  },
  compute: ({ n: text }) => {
    const n = readInt(text, 'n', 18);
    check(n >= 2n, 'Enter a whole number of 2 or more.', 'n');
    const fs = factorize(n);
    check(fs, 'This number is too hard to factor here. Try a smaller one.', 'n');
    let count = 1;
    let total = 1n;
    let phi = n;
    for (const [p, e] of fs) {
      count *= e + 1;
      total *= (p ** BigInt(e + 1) - 1n) / (p - 1n);
      phi = (phi / p) * (p - 1n);
    }
    let q = n + 1n;
    while (!isPrime(q)) q++;
    return {
      factors: fs.map(([p, e]) => `${p}${sup(e)}`).join(' × '),
      prime: fs.length === 1 && fs[0][1] === 1,
      divisorCount: count,
      divisorSum: `${total}`,
      totient: `${phi}`,
      nextPrime: `${q}`,
      divisors: divisorsOf(fs).map(String),
    };
  },
  examples: [
    {
      title: '360',
      inputs: { n: '360' },
      outputs: {
        factors: '2³ × 3² × 5',
        prime: false,
        divisorCount: 24,
        divisorSum: '1170',
        totient: '96',
        nextPrime: '367',
      },
    },
    {
      title: 'A prime year',
      inputs: { n: '2027' },
      outputs: { factors: '2027', prime: true, divisorCount: 2, divisors: ['1', '2027'] },
    },
    {
      title: 'Product of two large primes',
      inputs: { n: '1000036000099' },
      outputs: {
        factors: '1000003 × 1000033',
        totient: '1000034000064',
        divisorSum: '1000038000136',
      },
    },
    {
      title: 'The largest prime below 10¹⁸',
      inputs: { n: '999999999999999989' },
      outputs: { prime: true, nextPrime: '1000000000000000003' },
    },
  ],
  refusals: [{ inputs: { n: '1' }, message: '2 or more' }],
});

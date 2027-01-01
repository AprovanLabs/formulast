import { check, defineFormula, f } from 'formulast';
import { bgcd, readInt } from '../_shared/num';
import { modPow } from '../_shared/primes';

const mod = (a: bigint, m: bigint) => ((a % m) + m) % m;

/** Multiplicative inverse by the extended Euclidean algorithm, or null. */
function inverse(a: bigint, m: bigint): bigint | null {
  let [r0, r1, s0, s1] = [mod(a, m), m, 1n, 0n];
  while (r1 !== 0n) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  return r0 === 1n ? mod(s0, m) : null;
}

const OPS = { mod: '', add: '+', subtract: '-', multiply: '×', divide: '÷', power: '^' } as const;

export default defineFormula({
  title: 'Modular arithmetic',
  summary:
    'Computes remainders, modular powers, and modular inverses on whole numbers of any practical size.',
  about:
    'Modular arithmetic keeps only the remainder after dividing by a modulus, the way a clock wraps around after 12. Results are always between 0 and m − 1, so −1 mod 5 is 4, unlike the % operator in many programming languages. Division multiplies by the modular inverse of b, which exists only when b and m share no common factor. A negative exponent likewise uses the inverse. Numbers up to 100 digits are handled exactly.',
  tags: [
    'modulo',
    'mod',
    'remainder',
    'modular exponentiation',
    'modular inverse',
    'clock arithmetic',
    'congruence',
    'number theory',
    'what is the remainder',
  ],
  equation: 'a mod m = a − m⌊a ÷ m⌋\na ÷ b ≡ a × b⁻¹ (mod m), where b × b⁻¹ ≡ 1',
  inputs: {
    operation: f.choice({
      label: 'Operation',
      default: 'power',
      options: {
        power: 'a ^ b',
        mod: 'a mod m',
        add: 'a + b',
        subtract: 'a − b',
        multiply: 'a × b',
        divide: 'a ÷ b',
      },
    }),
    a: f.text({ label: 'a', maxLength: 140 }),
    b: f.optional(
      f.text({
        label: 'b',
        maxLength: 140,
        when: { operation: ['power', 'add', 'subtract', 'multiply', 'divide'] },
        follows: { operation: { power: { label: 'Exponent b' } } },
      }),
    ),
    modulus: f.text({ label: 'Modulus (m)', maxLength: 140 }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    expression: f.text({ label: 'Congruence' }),
    inverseA: f.optional(f.text({ label: 'Inverse of a' })),
    inverseB: f.optional(f.text({ label: 'Inverse of b' })),
    gcd: f.text({ label: 'gcd(a, m)' }),
  },
  compute: ({ a: ta, operation, b: tb, modulus }) => {
    const a = readInt(ta, 'a', 100);
    const m = readInt(modulus, 'modulus', 100);
    check(m >= 1n, 'The modulus must be at least 1.', 'modulus');
    const invA = inverse(a, m);
    let r: bigint;
    let invB: bigint | null = null;
    let expression = `${a} mod ${m}`;
    if (operation === 'mod') r = mod(a, m);
    else {
      check(tb !== null && tb.trim() !== '', 'Enter b.', 'b');
      const b = readInt(tb, 'b', 100);
      invB = inverse(b, m);
      expression = `(${a} ${OPS[operation]} ${b < 0n ? `(${b})` : b}) mod ${m}`;
      switch (operation) {
        case 'add':
          r = mod(a + b, m);
          break;
        case 'subtract':
          r = mod(a - b, m);
          break;
        case 'multiply':
          r = mod(a * b, m);
          break;
        case 'divide':
          check(
            invB !== null,
            'b has no inverse for this modulus, because they share a common factor.',
            'b',
          );
          r = mod(a * invB, m);
          break;
        default:
          if (b < 0n) {
            check(
              invA !== null,
              'A negative exponent needs an inverse of a, and none exists for this modulus.',
              'b',
            );
            r = modPow(invA, -b, m);
          } else r = modPow(a, b, m);
      }
    }
    return {
      result: `${r}`,
      expression: `${expression} = ${r}`,
      inverseA: invA === null ? null : `${invA}`,
      inverseB: invB === null ? null : `${invB}`,
      gcd: `${bgcd(a, m)}`,
    };
  },
  examples: [
    {
      title: 'Modular power',
      inputs: { a: '4', operation: 'power', b: '13', modulus: '497' },
      outputs: { result: '445', inverseA: '373', inverseB: '153' },
    },
    {
      title: 'Negative remainder',
      inputs: { a: '-7', operation: 'mod', modulus: '26' },
      outputs: { result: '19' },
    },
    {
      title: 'Division through an inverse',
      inputs: { a: '7', operation: 'divide', b: '3', modulus: '11' },
      outputs: { result: '6', inverseB: '4' },
    },
    {
      title: 'Large exponent',
      inputs: { a: '2', operation: 'power', b: '1000000000000000000000', modulus: '1000000007' },
      outputs: { result: '741583475' },
    },
    {
      title: 'Negative exponent',
      inputs: { a: '3', operation: 'power', b: '-2', modulus: '11' },
      outputs: { result: '5' },
    },
  ],
  refusals: [
    { inputs: { a: '1', operation: 'divide', b: '4', modulus: '8' }, message: 'no inverse' },
  ],
});

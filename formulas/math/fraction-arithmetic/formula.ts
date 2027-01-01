import { check, defineFormula, f } from 'formulast';
import { abs, bgcd } from '../_shared/num';

type Q = [bigint, bigint];
const norm = (n: bigint, d: bigint): Q => {
  if (d < 0n) [n, d] = [-n, -d];
  const g = bgcd(n, d) || 1n;
  return [n / g, d / g];
};

function read(text: string, field: string): Q {
  const t = text
    .trim()
    .replace(/^[−–]/, '-')
    .replace(/[⁄∕]/g, '/')
    .replace(/\s*\/\s*/g, '/');
  check((t.match(/\d/g) ?? []).length <= 30, 'Use at most 30 digits.', field);
  const ratio = (n: string, d: string): Q => {
    check(BigInt(d) !== 0n, 'A denominator can’t be zero.', field);
    return [BigInt(n), BigInt(d)];
  };
  let m = /^([-+]?)(\d+)[\s-]+(\d+)\/(\d+)$/.exec(t);
  if (m) {
    const [n, d] = ratio(m[3], m[4]);
    const v = BigInt(m[2]) * d + n;
    return norm(m[1] === '-' ? -v : v, d);
  }
  m = /^([-+]?\d+)\/([-+]?\d+)$/.exec(t);
  if (m) return norm(...ratio(m[1], m[2]));
  m = /^([-+]?)(\d*)(?:\.(\d*))?$/.exec(t);
  check(
    m && (m[2] || m[3]),
    'Enter a fraction like 3/4, a mixed number like 1 1/2, or a decimal.',
    field,
  );
  const frac = m[3] ?? '';
  const v = BigInt((m[2] || '0') + frac);
  return norm(m[1] === '-' ? -v : v, 10n ** BigInt(frac.length));
}

const write = ([n, d]: Q) => (d === 1n ? `${n}` : `${n}/${d}`);
function mixed([n, d]: Q) {
  const a = abs(n);
  const w = a / d;
  const r = a % d;
  if (w === 0n || r === 0n) return write([n, d]);
  return `${n < 0n ? '-' : ''}${w} ${r}/${d}`;
}

/** Decimal expansion with any repeating block in parentheses. */
function expand([n, d]: Q): string {
  const sign = n < 0n ? '-' : '';
  const a = abs(n);
  const whole = a / d;
  let r = a % d;
  if (r === 0n) return `${sign}${whole}`;
  const seen = new Map<bigint, number>();
  let digits = '';
  while (r !== 0n && !seen.has(r) && digits.length < 60) {
    seen.set(r, digits.length);
    r *= 10n;
    digits += `${r / d}`;
    r %= d;
  }
  if (r === 0n) return `${sign}${whole}.${digits}`;
  const at = seen.get(r);
  if (at === undefined) return `${sign}${whole}.${digits}…`;
  return `${sign}${whole}.${digits.slice(0, at)}(${digits.slice(at)})`;
}

const toNumber = ([n, d]: Q) => Number(n) / Number(d);

export default defineFormula({
  title: 'Fraction arithmetic',
  summary:
    'Adds, subtracts, multiplies, or divides fractions and mixed numbers, or simplifies one.',
  about:
    'Type fractions as 3/4, mixed numbers as 2 1/3, or plain decimals and whole numbers. Results are exact and fully reduced. In the decimal form, digits in parentheses repeat forever. Leave the second fraction blank to simplify the first or turn a decimal into a fraction.',
  tags: [
    'fractions',
    'simplify fraction',
    'reduce fraction',
    'mixed number',
    'decimal to fraction',
    'improper fraction',
    'repeating decimal',
    'how to add fractions',
  ],
  equation: 'a/b ± c/d = (ad ± bc)/bd\na/b × c/d = ac/bd\na/b ÷ c/d = ad/bc',
  inputs: {
    first: f.text({ label: 'First fraction', maxLength: 60 }),
    operation: f.choice({
      label: 'Operation',
      default: 'add',
      options: {
        add: 'Add (+)',
        subtract: 'Subtract (−)',
        multiply: 'Multiply (×)',
        divide: 'Divide (÷)',
      },
    }),
    second: f.optional(
      f.text({
        label: 'Second fraction',
        help: 'Leave blank to simplify the first.',
        maxLength: 60,
      }),
    ),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    mixed: f.text({ label: 'Mixed number' }),
    decimal: f.text({ label: 'Decimal' }),
    value: f.number({ label: 'Approximate value' }),
    reciprocal: f.optional(f.text({ label: 'Reciprocal' })),
  },
  compute: ({ first, operation, second }) => {
    const [a, b] = read(first, 'first');
    let r: Q = [a, b];
    if (second !== null && second.trim() !== '') {
      const [c, d] = read(second, 'second');
      if (operation === 'add') r = norm(a * d + c * b, b * d);
      else if (operation === 'subtract') r = norm(a * d - c * b, b * d);
      else if (operation === 'multiply') r = norm(a * c, b * d);
      else {
        check(c !== 0n, 'You can’t divide by zero.', 'second');
        r = norm(a * d, b * c);
      }
    }
    return {
      result: write(r),
      mixed: mixed(r),
      decimal: expand(r),
      value: toNumber(r),
      reciprocal: r[0] === 0n ? null : write(norm(r[1], r[0])),
    };
  },
  examples: [
    {
      title: 'Adding mixed numbers',
      inputs: { first: '1 3/4', operation: 'add', second: '5/6' },
      outputs: { result: '31/12', mixed: '2 7/12', decimal: '2.58(3)', reciprocal: '12/31' },
    },
    {
      title: 'Subtracting below zero',
      inputs: { first: '1/3', operation: 'subtract', second: '3/2' },
      outputs: { result: '-7/6', mixed: '-1 1/6', decimal: '-1.1(6)' },
    },
    {
      title: 'Multiplying by a decimal',
      inputs: { first: '2/5', operation: 'multiply', second: '0.75' },
      outputs: { result: '3/10', decimal: '0.3', value: 0.3 },
    },
    {
      title: 'Dividing',
      inputs: { first: '6/7', operation: 'divide', second: '3/14' },
      outputs: { result: '4', mixed: '4', reciprocal: '1/4' },
    },
    {
      title: 'Simplifying',
      inputs: { first: '84/126', second: null },
      outputs: { result: '2/3', decimal: '0.(6)' },
    },
  ],
  refusals: [
    { inputs: { first: '1/0' }, message: 'denominator' },
    { inputs: { first: '1/2', operation: 'divide', second: '0' }, message: 'divide by zero' },
  ],
});

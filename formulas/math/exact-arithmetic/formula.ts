import { defineFormula, f, type JsonObject } from 'formulast';
import { evaluate } from './parse';
import { babs, expand, fracText, rounded } from './rational';

const brief = (s: string) =>
  s.length <= 60 ? s : `${s.slice(0, 40)}…${s.slice(-10)} (${s.length} characters)`;

export default defineFormula({
  title: 'Exact arithmetic',
  summary:
    'Evaluates an arithmetic expression exactly with fractions and big integers, without rounding errors.',
  about:
    'Evaluates one expression with exact fractions. Write numbers like 12, 0.25, or 6.02e23, and use + - * / ^ (or **), parentheses, and ! for factorial. ^ binds tighter than unary minus and groups right to left, so -2^2 is -4; exponents must be whole. % divides by 100. Adding a bare percentage, as in 200 + 10%, is refused as ambiguous. Write a mod b for the remainder, which takes the sign of b. Functions: abs, sqrt, floor, ceil, round(x, places), gcd, lcm, mod, factorial. round sends halves away from zero unless changed. Implicit multiplication, variables, and constants like pi are not supported. Repeating digits appear in parentheses, as in 0.1(6). An irrational square root is carried to about 60 significant digits and everything derived from it is marked approximate. Values are limited to 1,000 digits and factorials to 449.',
  tags: [
    'exact calculator',
    'big number calculator',
    'arbitrary precision',
    'fractions',
    'repeating decimal',
    'rational arithmetic',
    'bigint',
    'expression evaluator',
    'arithmetic',
    'why is 0.1 + 0.2 wrong',
  ],
  equation: 'a mod b = a − b·⌊a/b⌋',
  inputs: {
    expression: f.code({
      label: 'Expression',
      maxLength: 1000,
      help: 'Example: (2/3 + 0.25) * 4^3 - 17 mod 5. Functions: abs, sqrt, floor, ceil, round, gcd, lcm, mod, factorial.',
    }),
    places: f.integer({
      label: 'Decimal places',
      min: 1,
      max: 1000,
      default: 50,
      help: 'How far to look for a repeating block, and where to round. Terminating decimals are always shown in full.',
    }),
    rounding: f.choice({
      label: 'Rounding of halves',
      default: 'away',
      advanced: true,
      options: { away: 'Away from zero (2.5 → 3)', even: 'To even (2.5 → 2)' },
    }),
    roots: f.choice({
      label: 'Irrational square roots',
      default: 'approx',
      advanced: true,
      options: { approx: 'Approximate and mark', refuse: 'Refuse' },
    }),
    percentSign: f.choice({
      label: 'Meaning of %',
      default: 'percent',
      advanced: true,
      options: { percent: 'Percent (50% = 0.5)', mod: 'Remainder (7 % 3 = 1)' },
    }),
  },
  outputs: {
    result: f.text({ label: 'Result' }),
    exactness: f.text({ label: 'Exactness' }),
    note: f.optional(f.text({ label: 'Note' })),
    decimal: f.code({ label: 'Decimal' }),
    fraction: f.code({ label: 'Fraction' }),
    roundedValue: f.optional(f.text({ label: 'Rounded' })),
    period: f.optional(f.integer({ label: 'Repeating digits' })),
    digitCount: f.optional(f.integer({ label: 'Digits' })),
    steps: f.table({
      label: 'Intermediate values',
      max: 100,
      columns: { operation: f.text({ label: 'Operation' }), value: f.text({ label: 'Value' }) },
    }),
    data: f.hidden(f.json({ label: 'Structured result', shape: 'object' })),
  },
  compute: ({ expression, places, rounding, roots, percentSign }) => {
    const { value, steps } = evaluate(expression, {
      rounding,
      approx: roots === 'approx',
      modSign: percentSign === 'mod',
    });
    const x = expand(value, places, rounding);
    const frac = fracText(value);
    const approx = !!value.approx;
    const notes: string[] = [];
    if (x.kind === 'truncated')
      notes.push(
        `No repeating block closes within ${places} decimal places, so the decimal is cut off there. The fraction is exact.`,
      );
    if (steps.length >= 100) notes.push('Only the first 100 intermediate values are listed.');
    const exactness = {
      integer: 'Exact integer',
      terminating: 'Exact',
      repeating: 'Exact, repeating decimal',
      truncated: 'Exact fraction, decimal cut off',
      approximate: 'Approximate (irrational square root)',
    }[x.kind];
    const shown = approx ? `≈ ${x.text}` : x.text;
    const data: JsonObject = {
      exact: !approx,
      kind: x.kind,
      numerator: value.n.toString(),
      denominator: value.d.toString(),
      period: x.period,
    };
    return {
      result: brief(shown),
      exactness,
      note: notes.length ? notes.join(' ') : null,
      decimal: shown,
      fraction: approx ? `≈ ${frac}` : frac,
      roundedValue:
        x.kind === 'repeating' || x.kind === 'truncated' ? rounded(value, places, rounding) : null,
      period: x.period,
      digitCount: x.kind === 'integer' ? babs(value.n).toString().length : null,
      steps: steps.map((s) => ({
        operation: s.op.length > 120 ? `${s.op.slice(0, 117)}...` : s.op,
        value: (s.value.approx ? '≈ ' : '') + brief(fracText(s.value)),
      })),
      data,
    };
  },
  checks: {
    'Approximation is always marked': (o) => (o.data.exact === false) === o.result.startsWith('≈'),
  },
  probes: [
    { expression: '1/9973', places: 1000 },
    { expression: '1/(10^999+7)', places: 1000 },
    { expression: Array.from({ length: 80 }, () => '449!').join('+') },
    {
      expression: Array.from({ length: 60 }, (_, i) => `1/${1000003 + i * 2}`).join('+'),
      places: 1000,
    },
    { expression: Array.from({ length: 100 }, () => 'sqrt(2)').join('*') },
    { expression: `${'('.repeat(400)}1` },
    { expression: `${'-'.repeat(900)}1` },
    { expression: '3^2000/7^1100', places: 1000 },
    { expression: Array.from({ length: 90 }, () => '7^1100').join('*') },
  ],
  examples: [
    {
      title: 'Add decimals without float error',
      inputs: { expression: '0.1 + 0.2' },
      outputs: { decimal: '0.3', fraction: '3/10' },
    },
    {
      title: 'Sum of fractions',
      inputs: { expression: '1/7 + 1/6' },
      outputs: { decimal: '0.3(095238)', fraction: '13/42', period: 6 },
    },
    {
      title: 'Order total with sales tax',
      inputs: { expression: 'round(19.99 * 3 * (100% + 8.25%), 2)' },
      outputs: { decimal: '64.92', fraction: '1623/25' },
    },
    {
      title: 'Large power of two',
      inputs: { expression: '2^200' },
      outputs: {
        decimal: '1606938044258990275541962092341162602522202993782792835301376',
        digitCount: 61,
      },
    },
    {
      title: 'Integers, factorial, and remainder',
      inputs: { expression: 'lcm(4, 6, 10) * 30! + (-7 mod 3) + gcd(462, 1071)' },
      outputs: { decimal: '15915171588731463518178508800000023' },
    },
    {
      title: 'Approximate square root of 2',
      inputs: { expression: 'sqrt(2)', places: 20 },
      outputs: { decimal: '≈ 1.4142135623730950488', data: { exact: false } },
    },
  ],
  refusals: [
    { inputs: { expression: '1 / (3 - 3)' }, message: 'Division by zero' },
    { inputs: { expression: '2^0.5' }, message: 'whole numbers' },
  ],
});

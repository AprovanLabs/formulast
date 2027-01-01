import { check, defineFormula, f } from 'formulast';
import { type Dec, parseDecimal, plain, toDec, trim } from '../_shared/decimal';
import { abs } from '../_shared/num';

const RULES = {
  halfUp: 'Half away from zero (half up)',
  halfEven: 'Half to even (banker’s)',
  halfDown: 'Half toward zero (half down)',
  halfCeil: 'Half toward +∞',
  ceiling: 'Always up (ceiling)',
  floor: 'Always down (floor)',
  truncate: 'Toward zero (truncate)',
  away: 'Away from zero',
};
type Rule = keyof typeof RULES;

const int = (d: Dec, exp: number) => {
  const v = BigInt(d.digits || '0') * 10n ** BigInt(d.exp - exp);
  return d.neg ? -v : v;
};
const text = (v: bigint, exp: number, keep: boolean) => {
  const d: Dec = { neg: v < 0n, digits: String(abs(v)), exp };
  if (!keep) return plain(trim(d));
  if (exp < 0) d.digits = d.digits.padStart(-exp + 1, '0');
  return plain(d);
};

/** Rounds v/s to an integer multiple. */
function roundTo(v: bigint, s: bigint, rule: Rule): bigint {
  const a = abs(v);
  const q = a / s;
  const r = a % s;
  if (r === 0n) return v / s;
  const neg = v < 0n;
  const half = 2n * r - s;
  let up: boolean;
  switch (rule) {
    case 'halfUp':
      up = half >= 0n;
      break;
    case 'halfDown':
      up = half > 0n;
      break;
    case 'halfEven':
      up = half > 0n || (half === 0n && q % 2n === 1n);
      break;
    case 'halfCeil':
      up = half > 0n || (half === 0n && !neg);
      break;
    case 'ceiling':
      up = !neg;
      break;
    case 'floor':
      up = neg;
      break;
    case 'truncate':
      up = false;
      break;
    default:
      up = true;
  }
  const m = up ? q + 1n : q;
  return neg ? -m : m;
}

function read(t: string, field: string) {
  const d = trim(toDec(parseDecimal(t, field)));
  check(
    Math.abs(d.exp) <= 100 && d.digits.length <= 60,
    'Keep the number within 60 digits and 100 places of the decimal point.',
    field,
  );
  return d;
}

export default defineFormula({
  title: 'Number rounding',
  summary:
    'Rounds a number to a decimal place or any increment, under the rounding rule you choose.',
  about:
    'Round to a number of decimal places, using negative places for tens, hundreds, and so on, or to the nearest multiple of an increment such as 0.05 or 25. The rules differ on ties and on negative numbers. “Half up” here sends ties away from zero, as spreadsheets do, so −2.5 becomes −3. “Half toward +∞” sends −2.5 to −2, as some programming languages do. Banker’s rounding sends ties to the even neighbor. Arithmetic is done on the exact digits you type, so 1.005 rounds to 1.01. The table compares every rule.',
  tags: [
    'rounding',
    'round to nearest',
    'decimal places',
    'bankers rounding',
    'round half even',
    'floor and ceiling',
    'round to nearest 5',
    'truncate',
    'how do i round this number',
  ],
  equation: 'rounded = rule(x ÷ step) × step\nstep = 10^(−places) or the chosen increment',
  sources: [
    {
      title:
        'IEEE 754-2019, Standard for Floating-Point Arithmetic, clause 4.3 Rounding-direction attributes',
    },
  ],
  inputs: {
    number: f.text({ label: 'Number', maxLength: 100 }),
    mode: f.choice({
      label: 'Round to',
      default: 'places',
      options: { places: 'Decimal places', increment: 'An increment' },
    }),
    places: f.integer({
      label: 'Decimal places',
      help: '0 for whole numbers, −1 for tens, −2 for hundreds.',
      min: -50,
      max: 50,
      default: 2,
      when: { mode: 'places' },
    }),
    increment: f.optional(
      f.text({
        label: 'Increment',
        help: 'Such as 0.25, 5, or 1000.',
        maxLength: 60,
        when: { mode: 'increment' },
      }),
    ),
    rule: f.choice({ label: 'Rule', default: 'halfUp', options: RULES }),
  },
  outputs: {
    rounded: f.text({ label: 'Rounded' }),
    change: f.text({ label: 'Change', help: 'Rounded value minus the original.' }),
    value: f.number({ label: 'As a number' }),
    all: f.table({
      label: 'Every rule',
      columns: { rule: f.text({ label: 'Rule' }), result: f.text({ label: 'Result' }) },
    }),
  },
  compute: ({ number, mode, places, increment, rule }) => {
    const x = read(number, 'number');
    let step: Dec;
    if (mode === 'places') step = { neg: false, digits: '1', exp: -places };
    else {
      check(increment !== null, 'Enter an increment.', 'increment');
      step = read(increment, 'increment');
      check(!step.neg && step.digits !== '', 'The increment must be greater than 0.', 'increment');
    }
    const exp = Math.min(x.exp, step.exp, 0);
    const v = int(x, exp);
    const s = int(step, exp);
    const shown = Math.min(step.exp, 0);
    const scale = 10n ** BigInt(shown - exp);
    const fmt = (r: Rule) => text((roundTo(v, s, r) * s) / scale, shown, true);
    const res = roundTo(v, s, rule) * s;
    const rounded = fmt(rule);
    const diff = res - v;
    return {
      rounded,
      change: (diff > 0n ? '+' : '') + text(diff, exp, false),
      value: Number(rounded),
      all: (Object.keys(RULES) as Rule[]).map((r) => ({ rule: RULES[r], result: fmt(r) })),
    };
  },
  examples: [
    {
      title: 'Two decimal places',
      inputs: { number: '3.14159' },
      outputs: { rounded: '3.14', change: '-0.00159' },
    },
    {
      title: 'A tie that floats get wrong',
      inputs: { number: '1.005' },
      outputs: { rounded: '1.01', change: '+0.005' },
    },
    {
      title: 'Banker’s rounding',
      inputs: { number: '2.5', places: 0, rule: 'halfEven' },
      outputs: { rounded: '2' },
    },
    {
      title: 'Nearest hundred',
      inputs: { number: '12,345', places: -2 },
      outputs: { rounded: '12300', change: '-45' },
    },
    {
      title: 'Nearest nickel',
      inputs: { number: '4.37', mode: 'increment', increment: '0.05' },
      outputs: { rounded: '4.35' },
    },
    {
      title: 'Floor of a negative number',
      inputs: { number: '-1.2', places: 0, rule: 'floor' },
      outputs: { rounded: '-2' },
    },
    {
      title: 'Padding with zeros',
      inputs: { number: '7.5', places: 3 },
      outputs: { rounded: '7.500', change: '0' },
    },
    {
      title: 'Ceiling to the next 25',
      inputs: { number: '101', mode: 'increment', increment: '25', rule: 'ceiling' },
      outputs: { rounded: '125' },
    },
  ],
  refusals: [
    { inputs: { number: '3', mode: 'increment', increment: '0' }, message: 'greater than 0' },
  ],
});

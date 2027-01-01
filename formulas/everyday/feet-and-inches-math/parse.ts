import { check, gcd, refuse } from 'formulast';

/** A value in inches, or a plain number when `length` is false. */
export type Qty = { v: number; length: boolean };

const VULGAR: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
};
const METRIC: Record<string, number> = { mm: 1 / 25.4, cm: 1 / 2.54, m: 1000 / 25.4, yd: 36 };
const NUM = String.raw`(?:\d{1,7}(?:\.\d{1,6})?|\.\d{1,6})`;
const FRAC = String.raw`(\d{1,5})\s*\/\s*(\d{1,5})`;
// A whole number with a fraction, a fraction alone, or a decimal.
// Only an unspaced hyphen joins a mixed number; a spaced one subtracts.
const AMOUNT = String.raw`(?:(\d{1,7})(?:-|\s+)${FRAC}|${FRAC}|(${NUM}))`;
const FEET = String.raw`\s*(?:'|feet|foot|ft\.?)`;
const INCH = String.raw`\s*(?:"|inches|inch|in\.?)`;
const reFeet = new RegExp(AMOUNT + FEET + String.raw`(?:-(?=\d)|\s*)`, 'y');
const reInch = new RegExp(AMOUNT + INCH, 'y');
const reAmount = new RegExp(AMOUNT, 'y');
const reOther = new RegExp(`(${NUM})\\s*(mm|cm|m|yd|yards?)\\b`, 'y');

function amount(m: RegExpExecArray) {
  const frac = (a: string, b: string) => {
    check(+b > 0, 'A fraction can’t have zero on the bottom.', 'expression');
    return +a / +b;
  };
  if (m[1] !== undefined) return +m[1] + frac(m[2], m[3]);
  if (m[4] !== undefined) return frac(m[4], m[5]);
  return +m[6];
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[‘’′`´]/g, "'")
    .replace(/[“”″]|''/g, '"')
    .replace(/[−–—]/g, '-')
    .replace(
      /[½⅓⅔¼¾⅛⅜⅝⅞]/g,
      (c, i: number, t: string) => `${t[i - 1] === '-' ? '' : ' '}${VULGAR[c]}`,
    )
    .replace(/[×✕]/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d)\s*x\s*(?=[\d.(])/g, '$1 * ')
    .replace(/(["'a-z)])\s*x\s*(?=[\d.(])/g, '$1 * ')
    .replace(/\band\b/g, ' ')
    .trim();
}

export function evaluate(text: string): Qty {
  const s = normalize(text);
  check(s, 'Enter a measurement, such as 5\' 7 3/8".', 'expression');
  const out = run(s, false);
  // With no units anywhere, plain numbers are inches.
  return out.units ? out.q : run(s, true).q;
}

function run(s: string, bare: boolean): { q: Qty; units: boolean } {
  let units = false;
  let at = 0;
  const skip = () => {
    while (s[at] === ' ' || s[at] === '\n' || s[at] === '\t') at++;
  };
  const fail = (): never =>
    refuse(
      at >= s.length
        ? 'The calculation ends too soon. Add a value after the last operator.'
        : `Could not read “${s.slice(at, at + 12)}”. Write lengths like 5' 7 3/8" or 5 ft 7 in.`,
      'expression',
    );
  const match = (re: RegExp) => {
    re.lastIndex = at;
    const m = re.exec(s);
    if (m) at = re.lastIndex;
    return m;
  };

  const factor = (depth: number): Qty => {
    skip();
    check(depth < 20, 'Too many nested parentheses.', 'expression');
    if (s[at] === '-') {
      at++;
      const q = factor(depth + 1);
      return { v: -q.v, length: q.length };
    }
    if (s[at] === '(') {
      at++;
      const q = sum(depth + 1);
      skip();
      check(s[at] === ')', 'A closing parenthesis is missing.', 'expression');
      at++;
      return q;
    }
    const ft = match(reFeet);
    if (ft) {
      const feet = amount(ft) * 12;
      const inch = match(reInch) ?? match(reAmount);
      units = true;
      return { v: feet + (inch ? amount(inch) : 0), length: true };
    }
    const inch = match(reInch);
    if (inch) {
      units = true;
      return { v: amount(inch), length: true };
    }
    const other = match(reOther);
    if (other) {
      units = true;
      return { v: +other[1] * (METRIC[other[2]] ?? 36), length: true };
    }
    const n = match(reAmount);
    return n ? { v: amount(n), length: bare } : fail();
  };

  const product = (depth: number): Qty => {
    let a = factor(depth);
    for (;;) {
      skip();
      const op = s[at];
      if (op !== '*' && op !== '/') return a;
      at++;
      const b = factor(depth);
      if (op === '*') {
        if (bare && a.length && b.length) a = { v: a.v * b.v, length: true };
        else {
          check(
            !(a.length && b.length),
            'Multiplying two lengths gives an area. Multiply a length by a plain number.',
            'expression',
          );
          a = { v: a.v * b.v, length: a.length || b.length };
        }
      } else {
        check(Math.abs(b.v) > 1e-12, 'You can’t divide by zero.', 'expression');
        check(a.length || !b.length, 'A plain number can’t be divided by a length.', 'expression');
        a = { v: a.v / b.v, length: bare || (a.length && !b.length) };
      }
    }
  };

  const sum = (depth: number): Qty => {
    let a = product(depth);
    for (;;) {
      skip();
      const op = s[at];
      if (op !== '+' && op !== '-') return a;
      at++;
      const b = product(depth);
      a = { v: op === '+' ? a.v + b.v : a.v - b.v, length: a.length || b.length };
    }
  };

  const out = sum(0);
  skip();
  if (at < s.length) fail();
  check(Math.abs(out.v) <= 1e9, 'That result is too large.', 'expression');
  return { q: out, units };
}

/** Feet and inches rounded to 1/den inch. */
export function show(inches: number, den: number, withFeet = true) {
  const n = Math.round(Math.abs(inches) * den);
  const whole = Math.floor(n / den);
  const rest = n % den;
  const g = gcd(rest, den) || 1;
  const frac = rest ? `${rest / g}/${den / g}` : '';
  const feet = withFeet ? Math.floor(whole / 12) : 0;
  const inch = whole - feet * 12;
  const sign = inches < 0 && n ? '-' : '';
  const tail = inch && frac ? `${inch} ${frac}"` : frac ? `${frac}"` : `${inch}"`;
  if (!feet) return sign + tail;
  return inch || frac ? `${sign}${feet}' ${tail}` : `${sign}${feet}'`;
}

const HIGH = /[\ud800-\uffff]/;
const HIGHS = /[\ud800-\uffff]/g;

/** A key whose plain `<` order is Unicode code point order. */
export function textKey(s: string): string {
  if (!HIGH.test(s)) return s;
  return s.replace(HIGHS, (ch) => {
    const c = ch.charCodeAt(0);
    return String.fromCharCode(c >= 0xe000 ? c - 0x800 : c + 0x2000);
  });
}

export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const isDigit = (c: number) => c >= 48 && c <= 57;

function stripZeros(s: string) {
  let i = 0;
  while (i < s.length - 1 && s.charCodeAt(i) === 48) i++;
  return i ? s.slice(i) : s;
}

const compareDigits = (a: string, b: string) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);

const NUL = String.fromCharCode(0);

/** A key whose plain `<` order is natural order: digit runs first, compared by value. */
export function naturalKey(s: string): string {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s.charCodeAt(i);
    const d = isDigit(c);
    let j = i + 1;
    if (c === 0) out.push(`${NUL}1`);
    else if (d) {
      while (j < s.length && isDigit(s.charCodeAt(j))) j++;
      const digits = stripZeros(s.slice(i, j));
      out.push(`${NUL}0${String(digits.length).padStart(5, '0')}${digits}`);
    } else {
      while (j < s.length) {
        const e = s.charCodeAt(j);
        if (e === 0 || isDigit(e)) break;
        j++;
      }
      out.push(textKey(s.slice(i, j)));
    }
    i = j;
  }
  return out.join('');
}

/** An exact decimal: sign, integer digits, fraction digits. */
export interface Decimal {
  sign: number;
  whole: string;
  frac: string;
}

export function leadingNumber(s: string): Decimal | null {
  const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?/.exec(s)!;
  const whole = stripZeros(m[2] || '0');
  let frac = m[3] ?? '';
  let end = frac.length;
  while (end > 0 && frac.charCodeAt(end - 1) === 48) end--;
  frac = frac.slice(0, end);
  if (!m[2] && !m[3]) return null;
  const zero = whole === '0' && !frac;
  return { sign: zero ? 0 : m[1] === '-' ? -1 : 1, whole, frac };
}

export function compareDecimal(a: Decimal, b: Decimal): number {
  if (a.sign !== b.sign) return a.sign - b.sign;
  const c = compareDigits(a.whole, b.whole) || (a.frac < b.frac ? -1 : a.frac > b.frac ? 1 : 0);
  return a.sign < 0 ? -c : c;
}

export function splitLines(text: string): string[] {
  if (!text) return [];
  const lines = text.split(/\r\n|\n|\r/);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Reads \n, \t, and \\ in a separator. Returns null for any other escape. */
export function readSeparator(s: string): string | null {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '\\') {
      out += s[i];
      continue;
    }
    const c = s[++i];
    if (c === 'n') out += '\n';
    else if (c === 't') out += '\t';
    else if (c === '\\') out += '\\';
    else return null;
  }
  return out;
}

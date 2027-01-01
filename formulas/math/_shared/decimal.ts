import { check } from 'formulast';

/** An exact decimal: value = digits × 10^exp, where `digits` has no leading zeros ('' means zero). */
export interface Dec {
  neg: boolean;
  digits: string;
  exp: number;
}

export interface Parsed {
  neg: boolean;
  whole: string;
  frac: string;
  point: boolean;
  exp: number;
}

/** Reads forms like 1,234.50, -0.0042, 6.02e23, 6.02 × 10^23, and 6.02x10^-3. */
export function parseDecimal(text: string, field: string): Parsed {
  const t = text
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/\s+/g, '')
    .replace(/[x×*·]10\^?/i, 'e');
  const m = /^([-+]?)(\d*)(\.?)(\d*)(?:e([-+]?\d{1,4}))?$/i.exec(t);
  check(m && (m[2] || m[4]), 'Enter a number such as 0.00420, 1500, or 6.02e23.', field);
  const exp = m[5] ? Number(m[5]) : 0;
  check(Math.abs(exp) <= 1000, 'Keep the exponent between −1000 and 1000.', field);
  return { neg: m[1] === '-', whole: m[2], frac: m[4], point: m[3] === '.', exp };
}

export function toDec(p: Parsed): Dec {
  const digits = (p.whole + p.frac).replace(/^0+/, '');
  return { neg: p.neg && digits !== '', digits, exp: p.exp - p.frac.length };
}

/** Power of ten of the leading digit. */
export const magnitude = (d: Dec) => (d.digits ? d.exp + d.digits.length - 1 : 0);

/** Rounds half away from zero to `keep` leading digits, padding with zeros. */
export function roundTo(d: Dec, keep: number): Dec {
  if (!d.digits) return d;
  if (d.digits.length <= keep)
    return { ...d, digits: d.digits.padEnd(keep, '0'), exp: d.exp - (keep - d.digits.length) };
  let head = BigInt(d.digits.slice(0, keep));
  if (d.digits.charCodeAt(keep) >= 53) head += 1n;
  let s = String(head);
  let exp = d.exp + d.digits.length - keep;
  if (s.length > keep) {
    s = s.slice(0, keep);
    exp++;
  }
  return { neg: d.neg, digits: s, exp };
}

export function trim(d: Dec): Dec {
  const s = d.digits.replace(/0+$/, '');
  return { ...d, digits: s, exp: d.exp + d.digits.length - s.length };
}

const sign = (d: Dec) => (d.neg ? '-' : '');

/** Plain positional notation, keeping every digit held. */
export function plain(d: Dec): string {
  if (!d.digits) return '0';
  const n = d.digits.length;
  if (d.exp >= 0) return sign(d) + d.digits + '0'.repeat(d.exp);
  const at = n + d.exp;
  if (at > 0) return `${sign(d)}${d.digits.slice(0, at)}.${d.digits.slice(at)}`;
  return `${sign(d)}0.${'0'.repeat(-at)}${d.digits}`;
}

/** Mantissa and exponent with the exponent a multiple of `step`. */
export function mantissa(d: Dec, step = 1): { m: string; e: number } {
  if (!d.digits) return { m: '0', e: 0 };
  const e = Math.floor(magnitude(d) / step) * step;
  const lead = magnitude(d) - e + 1;
  const s = d.digits.padEnd(lead, '0');
  return { m: sign(d) + s.slice(0, lead) + (s.length > lead ? `.${s.slice(lead)}` : ''), e };
}

const SUP: Record<string, string> = { '-': '⁻' };
[...'⁰¹²³⁴⁵⁶⁷⁸⁹'].forEach((c, i) => {
  SUP[String(i)] = c;
});
export const superscript = (n: number) => [...String(n)].map((c) => SUP[c]).join('');
export const times10 = ({ m, e }: { m: string; e: number }) => `${m} × 10${superscript(e)}`;

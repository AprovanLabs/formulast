import { refuse } from 'formulast';

/** UTF-8 bytes of a string. Lone surrogates become U+FFFD. */
export function utf8(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    let c = ch.codePointAt(0)!;
    if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

export function parseHex(text: string, field: string): number[] {
  const t = text.replace(/0x/gi, '').replace(/[\s,:_-]/g, '');
  if (!/^[0-9a-fA-F]*$/.test(t)) refuse('Use only hexadecimal digits 0–9 and a–f.', field);
  if (t.length % 2) refuse('Hex bytes need an even number of digits.', field);
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 2) out.push(parseInt(t.slice(i, i + 2), 16));
  return out;
}

export const hex = (n: number | bigint, digits: number) =>
  n.toString(16).toUpperCase().padStart(digits, '0');

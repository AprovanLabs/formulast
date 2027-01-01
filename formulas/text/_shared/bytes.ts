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

/** Strict UTF-8 decoding. Returns null for invalid bytes. */
export function fromUtf8(b: number[]): string | null {
  const parts: string[] = [];
  for (let i = 0; i < b.length; ) {
    const x = b[i];
    let need = 0;
    let c = x;
    let min = 0;
    if (x < 0x80) need = 0;
    else if (x >= 0xc2 && x < 0xe0) [need, c, min] = [1, x & 31, 0x80];
    else if (x >= 0xe0 && x < 0xf0) [need, c, min] = [2, x & 15, 0x800];
    else if (x >= 0xf0 && x < 0xf5) [need, c, min] = [3, x & 7, 0x10000];
    else return null;
    if (i + need >= b.length) return null;
    for (let k = 1; k <= need; k++) {
      const y = b[i + k];
      if ((y & 0xc0) !== 0x80) return null;
      c = (c << 6) | (y & 63);
    }
    if (c < min || c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff)) return null;
    parts.push(String.fromCodePoint(c));
    i += need + 1;
  }
  return parts.join('');
}

export function parseHex(text: string, field: string): number[] {
  const t = text.replace(/0x/gi, '').replace(/[\s,:_-]/g, '');
  if (!/^[0-9a-fA-F]*$/.test(t)) refuse('Use only hexadecimal digits 0–9 and a–f.', field);
  if (t.length % 2) refuse('Hex bytes need an even number of digits.', field);
  const out: number[] = [];
  for (let i = 0; i < t.length; i += 2) out.push(parseInt(t.slice(i, i + 2), 16));
  return out;
}

export const toHex = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0')).join('');

import { check, refuse } from 'formulast';

export interface Address {
  /** 32 for IPv4, 128 for IPv6. */
  bits: 32 | 128;
  value: bigint;
}

export const allOnes = (bits: number) => (1n << BigInt(bits)) - 1n;

/** The mask of a prefix, as a number of `bits` width. */
export const maskOf = (bits: number, prefix: number) => allOnes(bits) ^ allOnes(bits - prefix);

export function parseV4(text: string): bigint | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (!m) return null;
  let v = 0n;
  for (const part of m.slice(1)) {
    const n = Number(part);
    if (n > 255) return null;
    v = (v << 8n) | BigInt(n);
  }
  return v;
}

export function parseV6(text: string): bigint | null {
  let t = text.toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(t) || !t.includes(':')) return null;
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (tail) {
    const v4 = parseV4(tail[1]);
    if (v4 === null || t[tail.index - 1] !== ':') return null;
    t = `${t.slice(0, tail.index)}${(v4 >> 16n).toString(16)}:${(v4 & 0xffffn).toString(16)}`;
  }
  const halves = t.split('::');
  if (halves.length > 2) return null;
  const read = (s: string) => (s === '' ? [] : s.split(':'));
  const head = read(halves[0]);
  const end = halves.length === 2 ? read(halves[1]) : [];
  const given = head.length + end.length;
  if (halves.length === 2 ? given > 7 : given !== 8) return null;
  if (![...head, ...end].every((g) => /^[0-9a-f]{1,4}$/.test(g))) return null;
  const groups = [...head, ...Array<string>(8 - given).fill('0'), ...end];
  let v = 0n;
  for (const g of groups) v = (v << 16n) | BigInt(parseInt(g, 16));
  return v;
}

export function parseAddress(text: string): Address | null {
  const t = text.trim();
  if (t.includes(':')) {
    const v = parseV6(t);
    return v === null ? null : { bits: 128, value: v };
  }
  const v = parseV4(t);
  return v === null ? null : { bits: 32, value: v };
}

export const showV4 = (v: bigint) => [24n, 16n, 8n, 0n].map((s) => (v >> s) & 255n).join('.');

export const groupsOf = (v: bigint) =>
  Array.from({ length: 8 }, (_, i) => Number((v >> BigInt(112 - 16 * i)) & 0xffffn));

/** Canonical text form from RFC 5952. */
export function showV6(v: bigint): string {
  const g = groupsOf(v);
  if (v >> 32n === 0xffffn) return `::ffff:${showV4(v & 0xffffffffn)}`;
  let best = -1;
  let len = 1;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > len) {
      best = i;
      len = j - i;
    }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (best < 0) return hex.join(':');
  return `${hex.slice(0, best).join(':')}::${hex.slice(best + len).join(':')}`;
}

export const showAddress = (bits: number, v: bigint) => (bits === 32 ? showV4(v) : showV6(v));

export const showBlock = (bits: number, v: bigint, prefix: number) =>
  `${showAddress(bits, v)}/${prefix}`;

/** Reads "address/prefix", or a bare address when `bare` allows it. */
export function parseBlock(text: string, field: string, bare = false) {
  const parts = text.trim().split('/');
  const shown = text.trim().slice(0, 60);
  const a = parts.length <= 2 ? parseAddress(parts[0]) : null;
  if (!a) refuse(`“${shown}” is not an IP address or CIDR block.`, field);
  if (parts.length === 1) {
    if (!bare)
      refuse(`Add a prefix length to “${shown}”, such as /${a.bits === 32 ? 24 : 64}.`, field);
    return { ...a, prefix: a.bits as number };
  }
  const p = parts[1].trim();
  check(
    /^\d{1,3}$/.test(p) && Number(p) <= a.bits,
    `The prefix length of “${shown}” must be between 0 and ${a.bits}.`,
    field,
  );
  return { ...a, prefix: Number(p) };
}

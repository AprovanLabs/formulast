import { check, refuse } from 'formulast';

export type Block = { start: number; size: number };

export const show = (n: number) =>
  [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
export const prefixOf = (size: number) => 32 - Math.round(Math.log2(size));
export const cidr = (b: Block) => `${show(b.start)}/${prefixOf(b.size)}`;

/** Reads `a.b.c.d/n`, clearing host bits. */
export function readBlock(text: string, field: string): Block {
  const t = text.trim();
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*\/\s*(\d{1,2})$/.exec(t);
  if (!m) refuse(`"${t.slice(0, 24)}" isn't an IPv4 block. Write one such as 10.0.0.0/22.`, field);
  const o = m.slice(1, 5).map(Number);
  const p = Number(m[5]);
  check(
    o.every((x) => x <= 255),
    'Each part of an address is between 0 and 255.',
    field,
  );
  check(p <= 32, 'The prefix is between 0 and 32.', field);
  const ip = ((o[0] * 256 + o[1]) * 256 + o[2]) * 256 + o[3];
  const size = 2 ** (32 - p);
  return { start: Math.floor(ip / size) * size, size };
}

export type Rule = 'standard' | 'links' | 'cloud';
const RULES: Record<Rule, { least: number; head: number; tail: number }> = {
  standard: { least: 4, head: 1, tail: 1 },
  links: { least: 2, head: 1, tail: 1 },
  cloud: { least: 16, head: 4, tail: 1 },
};

export const usableIn = (size: number, rule: Rule) =>
  size === 2 ? 2 : size - RULES[rule].head - RULES[rule].tail;

/** Addresses before and after the usable range. */
export const edgesIn = (size: number, rule: Rule): [number, number] =>
  size === 2 ? [0, 0] : [RULES[rule].head, RULES[rule].tail];

/** The smallest block that holds `hosts`, or null beyond IPv4. */
export function sizeFor(hosts: number, rule: Rule): number | null {
  for (let s = RULES[rule].least; s <= 2 ** 32; s *= 2) if (usableIn(s, rule) >= hosts) return s;
  return null;
}

/** Sorted, merged ranges. */
export function merge(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks.slice().sort((a, c) => a.start - c.start)) {
    const last = out[out.length - 1];
    if (last && b.start <= last.start + last.size)
      last.size = Math.max(last.start + last.size, b.start + b.size) - last.start;
    else out.push({ ...b });
  }
  return out;
}

/** Gaps of `space` between sorted, disjoint `taken` ranges. */
export function gaps(space: Block, taken: Block[]): Block[] {
  const out: Block[] = [];
  let at = space.start;
  for (const t of taken) {
    if (t.start > at) out.push({ start: at, size: t.start - at });
    at = Math.max(at, t.start + t.size);
  }
  const end = space.start + space.size;
  if (end > at) out.push({ start: at, size: end - at });
  return out;
}

/**
 * Places each size, in the given order, at the lowest aligned free address.
 * Returns the starts, or the index of the first that doesn't fit.
 */
export function place(
  space: Block,
  taken: Block[],
  sizes: number[],
): { starts: number[] } | { failed: number } {
  const busy = merge(taken);
  const starts: number[] = [];
  for (let i = 0; i < sizes.length; i++) {
    const s = sizes[i];
    let found = -1;
    for (const g of gaps(space, busy)) {
      const at = Math.ceil(g.start / s) * s;
      if (at + s <= g.start + g.size) {
        found = at;
        break;
      }
    }
    if (found < 0) return { failed: i };
    starts.push(found);
    let k = busy.length;
    while (k > 0 && busy[k - 1].start > found) k--;
    busy.splice(k, 0, { start: found, size: s });
  }
  return { starts };
}

/** The fewest aligned blocks covering a range. */
export function cover(range: Block): Block[] {
  const out: Block[] = [];
  let at = range.start;
  let left = range.size;
  while (left > 0) {
    let s = 1;
    while (s * 2 <= left && at % (s * 2) === 0) s *= 2;
    out.push({ start: at, size: s });
    at += s;
    left -= s;
  }
  return out;
}

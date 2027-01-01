// Small helpers shared by the JSON widgets.
import { type Json, type JsonObject, refuse } from 'formulast';

export const isObj = (v: unknown): v is JsonObject =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const has = (o: object, k: string): boolean => Object.hasOwn(o, k);

export type JsonType = 'null' | 'boolean' | 'number' | 'string' | 'array' | 'object';

export function typeOf(v: Json): JsonType {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v as JsonType;
}

/** Text cut to `most` characters, ending in an ellipsis when cut. */
export function clip(s: string, most = 120): string {
  if (s.length <= most) return s;
  let end = most - 1;
  const c = s.charCodeAt(end - 1);
  if (c >= 0xd800 && c <= 0xdbff) end--;
  return `${s.slice(0, end)}…`;
}

/** A short JSON rendering for tables and messages. */
export function preview(v: Json, most = 120): string {
  if (typeof v === 'string') return clip(JSON.stringify(v.slice(0, most + 1)), most);
  return clip(JSON.stringify(v), most);
}

/** One RFC 6901 reference token. */
export const token = (k: string | number): string =>
  typeof k === 'number' ? String(k) : k.replace(/~/g, '~0').replace(/\//g, '~1');

export const child = (path: string, k: string | number): string => `${path}/${token(k)}`;

/** The decoded tokens of an RFC 6901 pointer, or a message saying what is wrong. */
export function parsePointer(p: string): string[] | string {
  if (p === '') return [];
  if (p[0] !== '/') return 'A JSON Pointer is empty or starts with "/".';
  const parts = p.slice(1).split('/');
  for (let i = 0; i < parts.length; i++) {
    const t = parts[i];
    if (t.includes('~')) {
      if (/~(?![01])/.test(t)) return 'In a JSON Pointer, "~" must be followed by 0 or 1.';
      parts[i] = t.replace(/~1/g, '/').replace(/~0/g, '~');
    }
  }
  return parts;
}

/** The array index a pointer token names, or -1. */
export function indexOf(t: string, length: number): number {
  if (!/^(0|[1-9]\d{0,8})$/.test(t)) return -1;
  const i = Number(t);
  return i < length ? i : -1;
}

/** Number of Unicode code points. */
export function codePoints(s: string): number {
  let n = s.length;
  if (!/[\uD800-\uDBFF]/.test(s)) return n;
  for (let i = 0; i < s.length - 1; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        n--;
        i++;
      }
    }
  }
  return n;
}

/** Levels of containers: 0 for a scalar, 1 for []. */
export function depthOf(v: Json): number {
  if (typeof v !== 'object' || v === null) return 0;
  let d = 0;
  if (Array.isArray(v)) for (const x of v) d = Math.max(d, depthOf(x));
  else for (const k of Object.keys(v)) d = Math.max(d, depthOf(v[k]));
  return d + 1;
}

/** A counter of work that refuses once spent. */
export function meter(limit: number, message: string, field?: string): (n?: number) => void {
  let left = limit;
  return (n = 1) => {
    left -= n;
    if (left < 0) refuse(message, field);
  };
}

export type Spend = (n?: number) => void;

export function equal(a: Json, b: Json, spend?: Spend): boolean {
  if (spend) spend(1);
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!equal(a[i], b[i], spend)) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (const k of ka) if (!has(b, k) || !equal(a[k], b[k], spend)) return false;
  return true;
}

/** Text that is the same for equal values whatever their key order. */
export function canon(v: Json): string {
  if (typeof v !== 'object' || v === null) return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  const ks = Object.keys(v).sort();
  return `{${ks.map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`;
}

/** A string-keyed map that stays fast with thousands of keys in the sandbox. */
export class Dict<V> {
  private o: Record<string, V> = Object.create(null);
  size = 0;
  get(k: string): V | undefined {
    return this.o[k];
  }
  has(k: string): boolean {
    return k in this.o;
  }
  set(k: string, v: V): void {
    if (!(k in this.o)) this.size++;
    this.o[k] = v;
  }
  keys(): string[] {
    return Object.keys(this.o);
  }
}

/** Percent-decodes a URI fragment (without "#"), or null when malformed. */
export function unfragment(s: string): string | null {
  if (!s.includes('%')) return s;
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

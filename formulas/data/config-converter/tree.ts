import { readDay, refuse } from 'formulast';

export const MAX_DEPTH = 32;
export const MAX_NODES = 6000;

export class Num {
  constructor(
    readonly v: number,
    readonly float: boolean,
  ) {}
}
/** A date or time kept as written, in ISO form. */
export class Stamp {
  constructor(readonly text: string) {}
}
export type Table = Map<string, Node>;
export type Node = string | boolean | null | Num | Stamp | Node[] | Table;

export const isTable = (n: Node): n is Table => n instanceof Map;

export const clip = (s: string) => (s.length > 40 ? `${s.slice(0, 39)}…` : s);

export function fail(msg: string, line?: number): never {
  refuse(line ? `Line ${line}: ${msg}` : msg, 'source');
}

export class Ctx {
  notes = new Map<string, { count: number; first: string }>();
  nodes = 0;
  note(kind: string, detail: string) {
    const n = this.notes.get(kind);
    if (n) n.count++;
    else this.notes.set(kind, { count: 1, first: clip(detail) });
  }
  count(depth: number, line?: number) {
    if (depth > MAX_DEPTH) fail(`Nesting goes deeper than ${MAX_DEPTH} levels.`, line);
    if (++this.nodes > MAX_NODES) fail(`The document holds more than ${MAX_NODES} values.`, line);
  }
}

/** Significant digits and exponent of a decimal literal. */
function canon(s: string): string {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s)!;
  let d = (m[2] + (m[3] ?? '')).replace(/^0+/, '');
  if (!d) return '0';
  let e = Number(m[4] ?? 0) - (m[3] ?? '').length;
  let end = d.length;
  while (d.charCodeAt(end - 1) === 48) end--;
  e += d.length - end;
  d = d.slice(0, end);
  return `${m[1] === '-' ? '-' : ''}${d}e${e}`;
}

/** Reads a decimal literal, refusing any that a double cannot hold faithfully. */
export function decimal(s: string, at: number | (() => number)): Num {
  const line = () => (typeof at === 'number' ? at : at());
  const float = /[.eE]/.test(s);
  const v = Number(s);
  if (!Number.isFinite(v)) fail(`The number ${clip(s)} is out of range.`, line());
  if (!float) {
    if (!Number.isSafeInteger(v))
      fail(
        `The integer ${clip(s)} is too large to convert exactly. Quote it to keep it as text.`,
        line(),
      );
    return new Num(v === 0 ? 0 : v, false);
  }
  if (canon(s) !== canon(String(v)))
    fail(
      `The number ${clip(s)} has more precision than can be converted exactly. Quote it to keep it as text.`,
      line(),
    );
  return new Num(v, true);
}

export function intOf(v: number, s: string, line: number): Num {
  if (!Number.isSafeInteger(v))
    fail(
      `The integer ${clip(s)} is too large to convert exactly. Quote it to keep it as text.`,
      line,
    );
  return new Num(v === 0 ? 0 : v, false);
}

const STAMP =
  /^(\d{4}-\d\d-\d\d)(?:[Tt ](\d\d):(\d\d):(\d\d)(\.\d+)?(?:([Zz])|([+-])(\d\d):(\d\d))?)?$/;

/** Normalizes an ISO date or date-time, or returns null when invalid. */
export function stamp(s: string): Stamp | null {
  const m = STAMP.exec(s);
  if (!m || !readDay(m[1])) return null;
  if (m[2] === undefined) return new Stamp(m[1]);
  if (+m[2] > 23 || +m[3] > 59 || +m[4] > 59) return null;
  let z = m[6] ? 'Z' : '';
  if (m[7]) {
    if (+m[8] > 23 || +m[9] > 59) return null;
    z = `${m[7]}${m[8]}:${m[9]}`;
  }
  return new Stamp(`${m[1]}T${m[2]}:${m[3]}:${m[4]}${m[5] ?? ''}${z}`);
}

export function clock(s: string): Stamp | null {
  const m = /^(\d\d):(\d\d):(\d\d)(\.\d+)?$/.exec(s);
  return m && +m[1] < 24 && +m[2] < 60 && +m[3] < 60 ? new Stamp(s) : null;
}

export const isClock = (s: Stamp) => s.text[2] === ':';

/** A code point from hex digits. */
export function codePoint(hex: string, len: number, line: number): string {
  if (hex.length !== len || !/^[0-9a-fA-F]+$/.test(hex)) fail('Malformed escape sequence.', line);
  const c = parseInt(hex, 16);
  if (c > 0x10ffff || (c >= 0xd800 && c <= 0xdfff))
    fail(`Escape ${hex} is not a valid Unicode character.`, line);
  return String.fromCodePoint(c);
}

export function put(t: Table, k: string, v: Node, line: number) {
  if (t.has(k)) fail(`The key "${clip(k)}" appears twice.`, line);
  t.set(k, v);
}

/** Line number of an offset, for error messages. */
export function lineAt(s: string, i: number) {
  let n = 1;
  for (let j = s.indexOf('\n'); j >= 0 && j < i; j = s.indexOf('\n', j + 1)) n++;
  return n;
}

// Reads the options of a choice column and the quoting shared by the spec.

export interface Option {
  label: string;
  w: number;
}

const W = '(\\d+(?:\\.\\d+)?)\\s*(%?)';
const AFTER = new RegExp(`^\\s*[:=*]\\s*${W}`);
const TAIL = new RegExp(`^(.*?)(\\s*)([:=*])(\\s*)${W}$`);
const NUMBER = /^[-+]?[$€£¥]?\d+(?:[.,]\d+)*$/;
const PAIRS = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);

const isQuote = (c: string | undefined) => c === '"' || c === "'";

/**
 * Index of the quote that closes the one at `from`, or -1. A doubled quote stands for itself,
 * and the closing quote must be followed by the end, a separator in `stops`, or a weight.
 */
function closing(s: string, from: number, stops: string): number {
  const q = s[from];
  if (!isQuote(q)) return -1;
  for (let i = from + 1; i < s.length; i++) {
    if (s[i] !== q) continue;
    if (s[i + 1] === q) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < s.length && !s[j].trim()) j++;
    if (j === s.length || stops.includes(s[j])) return i;
    if (stops && ':=*'.includes(s[j])) {
      const g = AFTER.exec(s.slice(j, j + 120));
      if (g) {
        let k = j + g[0].length;
        while (k < s.length && !s[k].trim()) k++;
        if (k === s.length || stops.includes(s[k])) return i;
      }
    }
    // An apostrophe between letters belongs to the word.
    if (q === '"' || !/\p{L}/u.test(s[i + 1])) return -1;
  }
  return -1;
}
const inner = (s: string, end: number) =>
  s
    .slice(1, end)
    .split(s[0] + s[0])
    .join(s[0]);

export function unquote(s: string): string {
  const t = s.trim();
  return closing(t, 0, '') > 0 ? inner(t, t.length - 1) : t;
}

/** The text inside brackets that enclose all of it, or null. */
export function unwrap(s: string, openers = '('): string | null {
  const open = s[0];
  const close = PAIRS.get(open);
  if (!close || !openers.includes(open) || !s.endsWith(close)) return null;
  let depth = 0;
  let fresh = true;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (fresh && isQuote(c)) {
      const end = closing(s, i, `|,${close}`);
      if (end > 0) i = end;
      fresh = false;
      continue;
    }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return i === s.length - 1 ? s.slice(1, -1).trim() : null;
    if (c === open || c === '|' || c === ',') fresh = true;
    else if (c.trim()) fresh = false;
  }
  return null;
}

/** Splits on `sep` outside quoted options. */
function split(s: string, sep: string): string[] {
  const out: string[] = [];
  let from = 0;
  let fresh = true;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (fresh && isQuote(c)) {
      const end = closing(s, i, sep);
      if (end > 0) i = end;
    } else if (c === sep) {
      out.push(s.slice(from, i).trim());
      from = i + 1;
      fresh = true;
      continue;
    }
    if (c.trim()) fresh = false;
  }
  out.push(s.slice(from).trim());
  return out;
}

export const splitOptions = (s: string) => {
  const bars = split(s, '|');
  return bars.length > 1 ? bars : split(s, ',');
};

/** Whether an unquoted "label:digits" is one value, such as a clock time, ratio, or product. */
function joined(label: string, sep: string, spaced: boolean, w: string): boolean {
  if (sep === '=' || !/\d$/.test(label)) return false;
  if (NUMBER.test(label)) return true;
  if (spaced) return false;
  if (sep === '*') return /(?:^|[^\p{L}\d_.])\d+(?:\.\d+)?$/u.test(label);
  const two = /^[0-5]\d$/.test(w.split('.')[0]);
  // Seconds after hours and minutes; any other tail there is a weight, as in 9:30:3.
  if (/\d:\d+(?:\.\d+)?$/.test(label)) return two && /\d:[0-5]\d$/.test(label);
  return two && /(?:^|[^\p{L}\d_]|\dT)\d{1,2}$/u.test(label);
}

/**
 * Reads "a", "a:3", and '"09:30":3'. Returns a message when an option could be read either way.
 */
export function readOptions(parts: string[]): Option[] | string {
  let weighted = false;
  let unsure: RegExpExecArray | null = null;
  const opts = parts.map((s) => {
    const end = closing(s, 0, '|');
    if (end > 0) {
      const g = AFTER.exec(s.slice(end + 1));
      if (g) weighted = true;
      return { label: inner(s, end), w: g ? Number(g[1]) : 1 };
    }
    const g = TAIL.exec(s);
    if (!g?.[1]) return { label: s, w: 1 };
    const [, label, before, sep, after, w, pct] = g;
    if (!pct && joined(label, sep, !!(before || after), w)) {
      if (NUMBER.test(label)) unsure ??= g;
      return { label: s, w: 1 };
    }
    weighted = true;
    return { label: label.trim(), w: Number(w) };
  });
  const odd = unsure as RegExpExecArray | null;
  if (weighted && odd) {
    const [all, label, , , , w] = odd.map((x) => x.slice(0, 30));
    return `${all} could be a value or a weight. Write "${all}" to keep it as is or "${label}":${w} to weight it.`;
  }
  return opts;
}

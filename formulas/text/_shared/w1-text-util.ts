// Small helpers shared by the text tools of batch 1.

/** Whether `i` falls between the two halves of a surrogate pair. */
export function splitsPair(s: string, i: number): boolean {
  if (i <= 0 || i >= s.length) return false;
  const a = s.charCodeAt(i - 1);
  const b = s.charCodeAt(i);
  return a >= 0xd800 && a <= 0xdbff && b >= 0xdc00 && b <= 0xdfff;
}

/** Shortens text for display without cutting a surrogate pair. */
export function clip(s: string, most: number): string {
  if (s.length <= most) return s;
  const end = splitsPair(s, most - 1) ? most - 2 : most - 1;
  return `${s.slice(0, end)}…`;
}

/** Rough length of a string once written as JSON. */
export function jsonSize(s: string): number {
  let n = s.length + 2;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32) n += c === 10 || c === 9 || c === 13 ? 1 : 5;
    else if (c === 34 || c === 92) n++;
    else if (c >= 0xd800 && c <= 0xdfff) n += 5;
  }
  return n;
}

/** The non-blank lines of a text, trimmed. */
export function linesOf(s: string): string[] {
  const out: string[] = [];
  for (const line of s.split(/\r\n|\r|\n/)) {
    const t = line.trim();
    if (t) out.push(t);
  }
  return out;
}

/**
 * Finds the line and column of offsets, both counted from 1. Columns count code points.
 * Line breaks are LF, CRLF, and a lone CR.
 */
export function locator(s: string) {
  const starts = [0];
  const re = /\r\n|\r|\n/g;
  for (let m = re.exec(s); m; m = re.exec(s)) starts.push(m.index + m[0].length);
  const astral = /[\ud800-\udbff][\udc00-\udfff]/.test(s);
  let line = 0;
  let seen = 0;
  let pairs = 0;
  return (at: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= at) lo = mid;
      else hi = mid - 1;
    }
    if (!astral) return { line: lo + 1, column: at - starts[lo] + 1 };
    if (lo !== line || at < seen) {
      line = lo;
      seen = starts[lo];
      pairs = 0;
    }
    for (; seen < at; seen++) if (splitsPair(s, seen)) pairs++;
    return { line: lo + 1, column: at - starts[lo] - pairs + 1 };
  };
}

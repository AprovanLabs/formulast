const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}';
const CH = `(?:(?![${CJK}])[\\p{L}\\p{M}\\p{N}])`;
const WORD = new RegExp(`[${CJK}]|${CH}+(?:(?:['’\\-]|(?<=\\p{N})[.,](?=\\p{N}))${CH}+)*`, 'gu');

/**
 * Words in reading order. Inner apostrophes and hyphens join, as do separators inside
 * numbers. Each Chinese or Japanese character counts as one word.
 */
export const wordsOf = (text: string): string[] => text.match(WORD) ?? [];

/** Sentences: runs of text ended by terminal punctuation or a line break. */
export function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?…])["'”’)\]]*\s+|(?<=[。！？])|\n/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** "2 min 30 s" for a number of seconds. */
export function showTime(seconds: number): string {
  const s = Math.round(seconds);
  if (s < 60) return `${s} s`;
  if (s < 3600) {
    const r = s % 60;
    return `${Math.floor(s / 60)} min${r ? ` ${r} s` : ''}`;
  }
  const m = Math.round(s / 60);
  const h = Math.floor(m / 60)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

/** Counts of each distinct string, in sorted order. Sorting avoids slow hash tables in the sandbox. */
export function tally(xs: string[]): { keys: string[]; counts: number[] } {
  const sorted = xs.slice().sort();
  const keys: string[] = [];
  const counts: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const last = keys.length - 1;
    if (last >= 0 && keys[last] === sorted[i]) counts[last]++;
    else {
      keys.push(sorted[i]);
      counts.push(1);
    }
  }
  return { keys, counts };
}

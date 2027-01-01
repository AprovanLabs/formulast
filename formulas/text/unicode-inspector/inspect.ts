import { EXTENSIONS, LETTERS, NAMES, RUNS, SCRIPTS, SETS, SYMBOLS, TYPOGRAPHY } from './data';

export type Kind = 'invisible' | 'control' | 'bidi' | 'space' | 'lookalike' | 'other';

export const hex = (c: number) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`;

export function utf8(c: number): string {
  let b: number[];
  if (c < 0x80) b = [c];
  else if (c < 0x800) b = [0xc0 | (c >> 6), 0x80 | (c & 63)];
  else if (c >= 0xd800 && c <= 0xdfff) return '';
  else if (c < 0x10000) b = [0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
  else b = [0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
  return b.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

const table = (s: string) => {
  const m = new Map<number, string>();
  for (const e of s.split(' ')) m.set(Number.parseInt(e.slice(0, -1), 16), e.slice(-1));
  return m;
};

const CATEGORIES: [string, string][] = [
  ['Ll', 'Lowercase letter'],
  ['Lu', 'Uppercase letter'],
  ['Lo', 'Letter'],
  ['Lt', 'Titlecase letter'],
  ['Lm', 'Modifier letter'],
  ['Mn', 'Combining mark'],
  ['Mc', 'Spacing mark'],
  ['Me', 'Enclosing mark'],
  ['Nd', 'Digit'],
  ['Nl', 'Letter number'],
  ['No', 'Number'],
  ['Po', 'Punctuation'],
  ['Pd', 'Dash'],
  ['Ps', 'Opening punctuation'],
  ['Pe', 'Closing punctuation'],
  ['Pi', 'Opening quote'],
  ['Pf', 'Closing quote'],
  ['Pc', 'Connector punctuation'],
  ['So', 'Symbol'],
  ['Sm', 'Math symbol'],
  ['Sc', 'Currency symbol'],
  ['Sk', 'Modifier symbol'],
  ['Zs', 'Space separator'],
  ['Zl', 'Line separator'],
  ['Zp', 'Paragraph separator'],
  ['Cc', 'Control'],
  ['Cf', 'Format'],
  ['Cs', 'Surrogate'],
  ['Co', 'Private use'],
  ['Cn', 'Unassigned'],
];
const tests = (g: string) =>
  CATEGORIES.filter(([k]) => k[0] === g).map(([k, name]) => ({
    k,
    name,
    re: new RegExp(`\\p{${k}}`, 'u'),
  }));
const categoryTests = [...'LMNPSZC'].map((g) => ({
  re: new RegExp(`\\p{${g}}`, 'u'),
  list: tests(g),
}));

function category(c: number, ch: string) {
  if ((c >= 0x4e00 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7a3))
    return { k: 'Lo', name: 'Letter' };
  for (const g of categoryTests)
    if (g.re.test(ch)) for (const t of g.list) if (t.re.test(ch)) return t;
  return { k: 'Cn', name: 'Unassigned' };
}

const AUGMENT = new Map<string, string[]>([
  ['Han', ['Hanb', 'Hntl', 'Jpan', 'Kore']],
  ['Hiragana', ['Jpan']],
  ['Katakana', ['Jpan']],
  ['Hangul', ['Kore']],
  ['Bopomofo', ['Hanb']],
]);

const scriptName = (s: string) => s.replace(/_/g, ' ');
const SCRIPT_LIST = SCRIPTS.split(' ');
const num = (s: string) => Number.parseInt(s, 36);

/** The last index in sorted `starts` whose value is at most `c`. */
function floor(starts: number[], c: number) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= c) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The augmented script set of UTS #39. */
function augment(list: string[]) {
  const set: string[] = [];
  for (const s of list) {
    if (!set.includes(s)) set.push(s);
    for (const a of AUGMENT.get(s) ?? []) if (!set.includes(a)) set.push(a);
  }
  return set;
}

function scriptFinder() {
  const starts: number[] = [];
  const which: number[] = [];
  let at = 0;
  for (const r of RUNS.split(',')) {
    const [gap, k] = r.split('.');
    at += num(gap);
    starts.push(at);
    which.push(num(k));
  }
  const ext = EXTENSIONS.split(',').map((e) => e.split('.').map(num));
  const extStarts = ext.map((e) => e[0]);
  const sets = SETS.split(',');
  const single = new Map<number, string[]>();
  const many = new Map<number, string[]>();
  return (c: number): { script: string; set: string[] | null } => {
    const k = which[floor(starts, c)];
    const script = SCRIPT_LIST[k];
    const e = ext[floor(extStarts, c)];
    if (c >= e[0] && c <= e[0] + e[1]) {
      let set = many.get(e[2]);
      if (!set) {
        set = augment(sets[e[2]].split(' ').map((i) => SCRIPT_LIST[num(i)]));
        many.set(e[2], set);
      }
      return { script, set };
    }
    if (k < 2) return { script, set: null };
    let set = single.get(k);
    if (!set) {
      set = augment([script]);
      single.set(k, set);
    }
    return { script, set };
  };
}

const IGNORABLE = /[\p{Default_Ignorable_Code_Point}\ufff9-\ufffb\u2800\u{1d159}]/u;
const BIDI = /\p{Bidi_Control}/u;
const SELECTOR = /\p{Variation_Selector}/u;
const PICTO = /\p{Extended_Pictographic}/u;
const EMOJI = /\p{Emoji}/u;
const MODIFIER = /\p{Emoji_Modifier}/u;
const JOINING =
  /[\p{sc=Arabic}\p{sc=Syriac}\p{sc=Mongolian}\p{sc=Nko}\p{sc=Devanagari}\p{sc=Bengali}\p{sc=Gurmukhi}\p{sc=Gujarati}\p{sc=Oriya}\p{sc=Tamil}\p{sc=Telugu}\p{sc=Kannada}\p{sc=Malayalam}\p{sc=Sinhala}\p{sc=Myanmar}\p{sc=Khmer}\p{sc=Tibetan}]/u;
const HAN = /\p{sc=Han}/u;
const MONGOLIAN = /\p{sc=Mongolian}/u;
const LETTERISH = /[\p{L}\p{M}]/u;
const EAST_ASIAN = new Set([
  'Han',
  'Hiragana',
  'Katakana',
  'Hangul',
  'Bopomofo',
  'Hanb',
  'Hntl',
  'Jpan',
  'Kore',
]);
const CJK = new Set(['Han', 'Hiragana', 'Katakana', 'Hangul', 'Bopomofo']);

/** The ASCII form of a styled compatibility character, or ''. */
function styled(c: number, ch: string): string {
  const inRange =
    (c >= 0x2100 && c <= 0x214f && c !== 0x2120 && c !== 0x2122) ||
    (c >= 0x2160 && c <= 0x217f) ||
    (c >= 0xfb00 && c <= 0xfb06) ||
    (c >= 0xff01 && c <= 0xff5e) ||
    (c >= 0x1d400 && c <= 0x1d7ff);
  if (!inRange) return '';
  const k = ch.normalize('NFKC');
  if (k === ch) return '';
  if (c >= 0xff01 && c <= 0xff5e) return k;
  return /^[A-Za-z0-9]+$/.test(k) ? k : '';
}

export type Info = {
  c: number;
  ch: string;
  cat: string;
  catName: string;
  script: string;
  set: string[] | null;
  name: string;
  kind: Kind | null;
  /** ASCII replacement for a look-alike. */
  plain: string;
  /** Whether the look-alike is a letter of another script. */
  foreign: boolean;
  word: boolean;
};

export type Char = { info: Info; at: number; kind: Kind | null };

function describe(c: number, cat: string, catName: string, script: string) {
  if (c >= 0xfe00 && c <= 0xfe0f) return `Variation selector ${c - 0xfe00 + 1}`;
  if (c >= 0xe0100 && c <= 0xe01ef) return `Variation selector ${c - 0xe0100 + 17}`;
  if (c >= 0xe0020 && c <= 0xe007e) return `Tag "${String.fromCharCode(c - 0xe0000)}"`;
  if (c >= 0x180b && c <= 0x180f) return 'Mongolian free variation selector';
  if (c >= 0xff01 && c <= 0xff5e) return 'Fullwidth form';
  if (c >= 0x1d400 && c <= 0x1d7ff) return 'Mathematical alphanumeric symbol';
  if (c >= 0x2160 && c <= 0x217f) return 'Roman numeral';
  if (c >= 0xfb00 && c <= 0xfb06) return 'Latin ligature';
  if (c >= 0x2100 && c <= 0x214f) return 'Letterlike symbol';
  if ((c & 0xfffe) === 0xfffe || (c >= 0xfdd0 && c <= 0xfdef)) return 'Noncharacter';
  if (cat === 'Cs') return 'Lone surrogate';
  if (script === 'Common' || script === 'Inherited' || script === 'Unknown') return catName;
  return `${scriptName(script)} ${catName.toLowerCase()}`;
}

export function inspect(text: string, typography: boolean) {
  const letters = table(LETTERS);
  const symbols = table(SYMBOLS);
  if (typography) for (const [c, v] of table(TYPOGRAPHY)) symbols.set(c, v);
  const names = new Map<number, string>();
  for (const e of NAMES.split('|')) {
    const i = e.indexOf(':');
    names.set(Number.parseInt(e.slice(0, i), 16), e.slice(i + 1));
  }
  const find = scriptFinder();
  // Prefixed keys on a plain object stay fast with thousands of entries in QuickJS.
  const memo: Record<string, Info | undefined> = {};

  const infoOf = (c: number): Info => {
    const key = `_${c}`;
    const known = memo[key];
    if (known) return known;
    const ch = String.fromCodePoint(c);
    const { k: cat, name: catName } = category(c, ch);
    const { script, set } =
      cat === 'Cn' || cat === 'Co' || cat === 'Cs' ? { script: 'Unknown', set: null } : find(c);
    let kind: Kind | null = null;
    let plain = '';
    let foreign = false;
    if (cat === 'Cc') {
      if (c !== 9 && c !== 10 && c !== 13) kind = 'control';
    } else if (c > 127) {
      if (BIDI.test(ch)) kind = 'bidi';
      else if (IGNORABLE.test(ch)) kind = 'invisible';
      else if (cat[0] === 'Z') kind = 'space';
      else if (cat === 'Cs' || cat === 'Co' || cat === 'Cn' || c === 0xfffd) kind = 'other';
      else if (symbols.has(c)) {
        kind = 'lookalike';
        plain = symbols.get(c)!;
      } else if (letters.has(c)) {
        plain = letters.get(c)!;
        foreign = true;
      } else {
        plain = styled(c, ch);
        if (plain) kind = 'lookalike';
      }
    }
    const info: Info = {
      c,
      ch,
      cat,
      catName,
      script,
      set,
      name: names.get(c) ?? describe(c, cat, catName, script),
      kind,
      plain,
      foreign,
      word: cat[0] === 'L' || cat[0] === 'M',
    };
    memo[key] = info;
    return info;
  };

  const chars: Char[] = [];
  const counts = new Map<string, number>();
  let total = 0;
  let cjk = 0;
  for (let i = 0; i < text.length; ) {
    const info = infoOf(text.codePointAt(i)!);
    chars.push({ info, at: i, kind: info.kind });
    i += info.ch.length;
    if (info.cat[0] === 'L' && info.script !== 'Common' && info.kind !== 'invisible') {
      counts.set(info.script, (counts.get(info.script) ?? 0) + 1);
      total++;
      if (CJK.has(info.script)) cjk++;
    }
  }
  const latin = (counts.get('Latin') ?? 0) * 2 > total;
  const n = chars.length;
  const at = (i: number) => (i >= 0 && i < n ? chars[i].info : null);

  // Leave joiners and selectors alone where they do their ordinary job.
  for (let i = 0; i < n; i++) {
    const x = chars[i];
    const { c, ch } = x.info;
    if (x.kind === 'lookalike' && c >= 0xff01 && c <= 0xff5e && cjk * 2 > total) x.kind = null;
    if (x.kind !== 'invisible') continue;
    const prev = at(i - 1);
    const next = at(i + 1);
    if (!prev) continue;
    if (c === 0x200d || c === 0x200c) {
      if (c === 0x200d && next && PICTO.test(next.ch)) {
        // Look past at most one variation selector or skin tone modifier.
        const j = prev.c === 0xfe0f || MODIFIER.test(prev.ch) ? i - 2 : i - 1;
        if (j >= 0 && PICTO.test(chars[j].info.ch)) x.kind = null;
      }
      if (
        LETTERISH.test(prev.ch) &&
        JOINING.test(prev.ch) &&
        (!next || !LETTERISH.test(next.ch) || JOINING.test(next.ch))
      )
        x.kind = null;
    } else if (SELECTOR.test(ch) && !SELECTOR.test(prev.ch)) {
      if ((c === 0xfe0e || c === 0xfe0f) && EMOJI.test(prev.ch)) x.kind = null;
      else if (c >= 0x180b && c <= 0x180f) {
        if (MONGOLIAN.test(prev.ch)) x.kind = null;
      } else if (HAN.test(prev.ch)) x.kind = null;
    } else if (c >= 0xe0020 && c <= 0xe007e && prev.c === 0x1f3f4) {
      // A flag holds up to seven tags closed by U+E007F. Anything else stays flagged.
      let j = i;
      while (j < n && j - i <= 7 && chars[j].info.c >= 0xe0020 && chars[j].info.c <= 0xe007e) j++;
      if (j < n && j - i <= 7 && chars[j].info.c === 0xe007f) {
        for (let k = i; k <= j; k++) chars[k].kind = null;
        i = j;
      }
    }
  }

  // Words, read across hidden characters.
  const mixed: { word: string; index: number; scripts: string }[] = [];
  const inWord = (x: Char) => x.info.word || (x.info.kind === 'invisible' && x.info.cat !== 'So');
  for (let i = 0; i < n; ) {
    if (!inWord(chars[i])) {
      i++;
      continue;
    }
    let j = i;
    let set: string[] | null = null;
    let rest: string[] | null = null;
    let last: string[] | null = null;
    let seen: string[] = [];
    let hasLatin = false;
    let foreign = 0;
    let count = 0;
    for (; j < n && inWord(chars[j]); j++) {
      const f = chars[j].info;
      if (!f.word || f.kind === 'invisible') continue;
      if (f.cat[0] === 'L') {
        count++;
        if (f.foreign) foreign++;
        if (f.script === 'Latin') hasLatin = true;
        if (f.script !== 'Common' && !seen.includes(f.script)) seen.push(f.script);
      }
      if (f.set && f.set !== last) {
        last = f.set;
        set = set ? set.filter((s) => f.set!.includes(s)) : f.set;
        if (!f.set.includes('Latin')) rest = rest ? rest.filter((s) => f.set!.includes(s)) : f.set;
      }
    }
    // Latin beside one East Asian writing system is ordinary, as in "Tシャツ".
    const isMixed =
      set !== null && set.length === 0 && !(hasLatin && rest?.some((s) => EAST_ASIAN.has(s)));
    if (isMixed) {
      if (seen.length < 2)
        seen = [
          ...new Set(
            chars.slice(i, j).flatMap((x) => (x.info.set && x.info.word ? [x.info.set[0]] : [])),
          ),
        ];
      let word = '';
      for (let k = i; k < j; k++)
        word += chars[k].kind === 'invisible' ? `[${hex(chars[k].info.c)}]` : chars[k].info.ch;
      mixed.push({ word, index: i, scripts: seen.map(scriptName).join(', ') });
    }
    if (foreign && ((isMixed && hasLatin) || (latin && foreign === count && count > 1)))
      for (let k = i; k < j; k++) if (chars[k].info.foreign) chars[k].kind = 'lookalike';
    i = j;
  }

  const scripts = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([s, k]) => ({ script: scriptName(s), count: k }));
  return { chars, mixed, scripts };
}

export const label = scriptName;

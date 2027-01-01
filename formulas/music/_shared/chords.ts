import { refuse } from 'formulast';
import {
  type Degree,
  degree,
  degreesOf,
  LETTERS,
  mod,
  type Note,
  name,
  plain,
  type Style,
  toneOf,
} from './theory';

export interface ChordType {
  symbol: string;
  label: string;
  degrees: Degree[];
  mask: number;
}

export const maskOf = (ds: Degree[]) => ds.reduce((m, d) => m | (1 << mod(d.semis)), 0);

/** Most common first, which settles ties when naming a set of notes. */
export const TYPES: ChordType[] = (
  [
    ['', 'major', '1 3 5'],
    ['m', 'minor', '1 b3 5'],
    ['7', 'dominant seventh', '1 3 5 b7'],
    ['maj7', 'major seventh', '1 3 5 7'],
    ['m7', 'minor seventh', '1 b3 5 b7'],
    ['sus4', 'suspended fourth', '1 4 5'],
    ['sus2', 'suspended second', '1 2 5'],
    ['dim', 'diminished', '1 b3 b5'],
    ['aug', 'augmented', '1 3 #5'],
    ['5', 'power chord', '1 5'],
    ['6', 'major sixth', '1 3 5 6'],
    ['m6', 'minor sixth', '1 b3 5 6'],
    ['m7b5', 'half-diminished seventh', '1 b3 b5 b7'],
    ['dim7', 'diminished seventh', '1 b3 b5 bb7'],
    ['add9', 'added ninth', '1 3 5 9'],
    ['madd9', 'minor added ninth', '1 b3 5 9'],
    ['7sus4', 'seventh suspended fourth', '1 4 5 b7'],
    ['mMaj7', 'minor major seventh', '1 b3 5 7'],
    ['9', 'dominant ninth', '1 3 5 b7 9'],
    ['maj9', 'major ninth', '1 3 5 7 9'],
    ['m9', 'minor ninth', '1 b3 5 b7 9'],
    ['6/9', 'six-nine', '1 3 5 6 9'],
    ['m6/9', 'minor six-nine', '1 b3 5 6 9'],
    ['add11', 'added eleventh', '1 3 5 11'],
    ['madd11', 'minor added eleventh', '1 b3 5 11'],
    ['7sus2', 'seventh suspended second', '1 2 5 b7'],
    ['9sus4', 'ninth suspended fourth', '1 4 5 b7 9'],
    ['7b9', 'seventh flat nine', '1 3 5 b7 b9'],
    ['7#9', 'seventh sharp nine', '1 3 5 b7 #9'],
    ['7#11', 'seventh sharp eleven', '1 3 5 b7 #11'],
    ['7b13', 'seventh flat thirteen', '1 3 5 b7 b13'],
    ['7#5', 'augmented seventh', '1 3 #5 b7'],
    ['7b5', 'seventh flat five', '1 3 b5 b7'],
    ['maj7#5', 'augmented major seventh', '1 3 #5 7'],
    ['maj7#11', 'major seventh sharp eleven', '1 3 5 7 #11'],
    ['maj7b5', 'major seventh flat five', '1 3 b5 7'],
    ['m11', 'minor eleventh', '1 b3 5 b7 9 11'],
    ['11', 'dominant eleventh', '1 3 5 b7 9 11'],
    ['13', 'dominant thirteenth', '1 3 5 b7 9 13'],
    ['maj13', 'major thirteenth', '1 3 5 7 9 13'],
    ['m13', 'minor thirteenth', '1 b3 5 b7 9 13'],
    ['maj11', 'major eleventh', '1 3 5 7 9 11'],
    ['13sus4', 'thirteenth suspended fourth', '1 4 5 b7 9 13'],
    ['mMaj9', 'minor major ninth', '1 b3 5 7 9'],
    ['9#11', 'ninth sharp eleven', '1 3 5 b7 9 #11'],
    ['maj9#11', 'major ninth sharp eleven', '1 3 5 7 9 #11'],
    ['13b9', 'thirteenth flat nine', '1 3 5 b7 b9 13'],
    ['13#11', 'thirteenth sharp eleven', '1 3 5 b7 9 #11 13'],
    ['7b9b13', 'seventh flat nine flat thirteen', '1 3 5 b7 b9 b13'],
    ['7#9b13', 'seventh sharp nine flat thirteen', '1 3 5 b7 #9 b13'],
    ['7alt', 'altered dominant', '1 3 b7 b9 #9 #11 b13'],
    ['7b9#11', 'seventh flat nine sharp eleven', '1 3 5 b7 b9 #11'],
    ['dimMaj7', 'diminished major seventh', '1 b3 b5 7'],
    ['(b5)', 'major flat five', '1 3 b5'],
    ['add#11', 'added sharp eleven', '1 3 5 #11'],
  ] as const
).map(([symbol, label, d]) => {
  const degrees = degreesOf(d);
  return { symbol, label, degrees, mask: maskOf(degrees) };
});

export const typeOf = (symbol: string) => TYPES.find((t) => t.symbol === symbol)!;

const MAJOR7 = /^(?:maj(?:or)?|ma(?!dd)|Maj(?:or)?|MAJ|Ma(?!dd)|M|Δ|∆|\^)/;

/** Reads what follows the root of a chord symbol. Null when it isn't one. */
export function readSuffix(raw: string): Degree[] | null {
  let s = plain(raw)
    .replace(/[(),\s]/g, '')
    .replace(/^(m|min|-)?69/, '$16/9')
    .replace('6/9', '6add9')
    .replace(/[Δ∆^](?!\d)/g, 'maj7');
  if (s.length > 24) return null;
  const t = new Map<number, Degree>();
  const set = (d: string) => {
    const x = degree(d);
    t.set(x.num, x);
  };
  ['1', '3', '5'].forEach(set);
  const eat = (re: RegExp) => {
    const m = re.exec(s);
    if (m) s = s.slice(m[0].length);
    return m;
  };
  let kind = 'maj';
  let seventh = 'b7';
  let ext = 0;
  const extra: Degree[] = [];

  if (eat(/^(?:ø|Ø|∅)7?/)) {
    kind = 'half';
    set('b3');
    set('b5');
    ext = 7;
  } else if (eat(/^(?:dim|Dim|°|º|o)/)) {
    kind = 'dim';
    set('b3');
    set('b5');
    seventh = 'bb7';
  } else if (eat(/^(?:aug|Aug|\+(?!\d)|\+(?=7))/)) {
    kind = 'aug';
    set('#5');
  } else if (!MAJOR7.test(s) && eat(/^(?:minor|min|mi|Min|m|-)/)) {
    kind = 'min';
    set('b3');
  }
  if (kind === 'maj' && s === '5') return degreesOf('1 5');
  if (kind === 'maj' && eat(/^alt7?/)) {
    if (s) return null;
    return typeOf('7alt').degrees;
  }
  // G2 and Am2 are chart shorthand for an added ninth.
  if ((kind === 'maj' || kind === 'min') && eat(/^2$/)) set('9');
  if (eat(MAJOR7)) seventh = '7';
  if (kind !== 'half') {
    const n = eat(/^(13|11|9|7|6)/);
    if (n) {
      ext = +n[1];
      if (ext === 6) set('6');
      else if (kind === 'dim' && ext > 7) return null;
    } else if (seventh === '7' && kind !== 'maj') return null;
  }
  if (ext >= 7) {
    set(seventh);
    if (ext >= 9) set('9');
    if (ext === 11) set('11');
    if (ext === 13) set('13');
  }
  while (s) {
    let m = eat(/^sus(2|4)?/i);
    if (m) {
      t.delete(3);
      set(m[1] ?? '4');
      continue;
    }
    m = eat(/^(?:add|Add)(b|#)?(13|11|9|6|4|2)/);
    if (m) {
      const num = m[2] === '2' ? '9' : m[2] === '4' ? '11' : m[2];
      set((m[1] ?? '') + num);
      continue;
    }
    // A bare extension after a seventh, as in G7(13) or Cmaj7(9).
    m = ext >= 7 && kind !== 'dim' ? eat(/^(13|11|9)/) : null;
    if (m) {
      set(m[1]);
      continue;
    }
    m = eat(/^(?:no|omit)(3|5)/i);
    if (m) {
      t.delete(+m[1]);
      continue;
    }
    if (eat(/^alt/)) {
      if (kind !== 'maj' || ext !== 7 || seventh !== 'b7' || s) return null;
      return typeOf('7alt').degrees;
    }
    if (eat(/^\+(?!\d)/)) {
      set('#5');
      continue;
    }
    m = eat(/^(b|#|-|\+)(13|11|9|5)/);
    if (!m) return null;
    const acc = m[1] === 'b' || m[1] === '-' ? 'b' : '#';
    const d = degree(acc + m[2]);
    if ((acc === 'b' && d.num === 11) || (acc === '#' && d.num === 13)) return null;
    if (d.num === 9 && t.get(9)?.alter && t.get(9)!.alter !== d.alter) extra.push(d);
    else t.set(d.num, d);
  }
  return [...t.values(), ...extra].sort((a, b) => a.num - b.num || a.alter - b.alter);
}

export interface Chord {
  root: Note;
  bass: Note | null;
  /** The suffix as written. */
  suffix: string;
  degrees: Degree[];
}

const ROOT = /^([A-G])(##|bb|#|b)?/;
const readRoot = (m: RegExpExecArray): Note => {
  const a = m[2] ?? '';
  return {
    letter: LETTERS.indexOf(m[1]),
    acc: a.startsWith('#') ? a.length : -a.length,
  };
};

/** Splits off a slash bass, leaving 6/9 alone. */
export function splitBass(s: string): [string, string | null] {
  const i = s.lastIndexOf('/');
  if (i < 0 || /^9/.test(s.slice(i + 1))) return [s, null];
  return [s.slice(0, i), s.slice(i + 1)];
}

export function readChord(text: string, anyCase = false): Chord | null {
  let s = plain(text.trim());
  if (anyCase)
    s = s
      .replace(/^[a-g]/, (c) => c.toUpperCase())
      .replace(/\/([a-g])/, (_, c) => `/${c.toUpperCase()}`);
  const [head, tail] = splitBass(s);
  const m = ROOT.exec(head);
  if (!m) return null;
  const suffix = head.slice(m[0].length);
  const degrees = readSuffix(suffix);
  if (!degrees) return null;
  let bass: Note | null = null;
  if (tail !== null) {
    const b = ROOT.exec(tail);
    if (!b || b[0] !== tail) return null;
    bass = readRoot(b);
  }
  return { root: readRoot(m), bass, suffix, degrees };
}

export function chord(text: string, field: string): Chord {
  const c = readChord(text, true);
  if (!c)
    refuse(
      `"${text.trim().slice(0, 24)}" isn't a chord symbol this reads. Try C, F#m7, Bbmaj7, G7b9, or D/F#.`,
      field,
    );
  return c;
}

export const sameDegrees = (a: Degree[], b: Degree[]) =>
  a.length === b.length && a.every((d, i) => d.num === b[i].num && d.alter === b[i].alter);

export const knownType = (ds: Degree[]) => TYPES.find((t) => sameDegrees(t.degrees, ds));

export const styled = (s: string, style: Style) =>
  style === 'ascii' ? s : s.replace(/#/g, '♯').replace(/b(?=\d)/g, '♭');

export const chordName = (
  root: Note,
  suffix: string,
  bass: Note | null,
  style: Style = 'symbols',
) => name(root, style) + styled(suffix, style) + (bass ? `/${name(bass, style)}` : '');

export const tones = (root: Note, ds: Degree[]) => ds.map((d) => toneOf(root, d));

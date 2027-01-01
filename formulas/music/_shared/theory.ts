import { check, f, refuse } from 'formulast';

export const LETTERS = 'CDEFGAB';
export const NATURAL = [0, 2, 4, 5, 7, 9, 11];
/** Position of each natural letter on the line of fifths, C = 0. */
const FIFTHS = [0, 2, 4, -1, 1, 3, 5];
const BY_FIFTH = [3, 0, 4, 1, 5, 2, 6];

export const mod = (n: number, m = 12) => ((n % m) + m) % m;

export interface Note {
  letter: number;
  acc: number;
}

export const pc = (n: Note) => mod(NATURAL[n.letter] + n.acc);
export const fifthsOf = (n: Note) => FIFTHS[n.letter] + 7 * n.acc;
export const fromFifths = (k: number): Note => ({
  letter: BY_FIFTH[mod(k + 1, 7)],
  acc: Math.floor((k + 1) / 7),
});

export type Style = 'symbols' | 'ascii';
export const styleInput = f.choice({
  label: 'Accidentals',
  options: { symbols: '♯ and ♭', ascii: '# and b' },
  default: 'symbols',
  advanced: true,
});

export function marks(acc: number, style: Style = 'symbols') {
  const one = acc > 0 ? (style === 'ascii' ? '#' : '♯') : style === 'ascii' ? 'b' : '♭';
  return one.repeat(Math.abs(acc));
}
export const name = (n: Note, style: Style = 'symbols') => LETTERS[n.letter] + marks(n.acc, style);

/** Turns typographic accidentals into # and b. */
export const plain = (s: string) =>
  s
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/𝄪/g, '##')
    .replace(/𝄫/g, 'bb')
    .replace(/♮/g, '')
    .replace(/[−–]/g, '-');

const accOf = (s: string) =>
  s === 'x' ? 2 : s.startsWith('#') ? s.length : s.startsWith('b') ? -s.length : 0;

export function readNote(text: string): (Note & { octave: number | null }) | null {
  const m = /^([A-Ga-g])(##|bb|#|b|x)?(-?\d)?$/.exec(plain(text.trim()));
  if (!m) return null;
  return {
    letter: LETTERS.indexOf(m[1].toUpperCase()),
    acc: accOf(m[2] ?? ''),
    octave: m[3] === undefined ? null : +m[3],
  };
}

export function note(text: string, field?: string) {
  const n = readNote(text);
  if (!n)
    refuse(`"${text.trim().slice(0, 20)}" isn't a note. Use a name such as C, F#, or Bb.`, field);
  return n;
}

export const midiOf = (n: Note & { octave: number | null }, fallback = 4) =>
  ((n.octave ?? fallback) + 1) * 12 + NATURAL[n.letter] + n.acc;

export const hz = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);

/** A note with its octave, or the frequency in hertz. */
export function readPitch(text: string, a4: number, field: string) {
  const t = text.trim().replace(/\s*hz$/i, '');
  if (/^(\d+\.?\d*|\.\d+)$/.test(t)) {
    const v = +t;
    check(v >= 10 && v <= 10000, 'Enter a frequency from 10 to 10,000 Hz.', field);
    const m = Math.round(69 + 12 * Math.log2(v / a4));
    return { hz: v, label: `${name(SHARP[mod(m)])}${Math.floor(m / 12) - 1}` };
  }
  const n = readNote(t);
  if (!n || n.octave === null)
    refuse('Enter a note with its octave, such as E2 or F#3, or a frequency in Hz.', field);
  const v = hz(midiOf(n), a4);
  check(v >= 10 && v <= 10000, 'Enter a note between about 10 and 10,000 Hz.', field);
  return { hz: v, label: `${name(n)}${n.octave}` };
}

const spellAll = (s: string): Note[] => s.split(' ').map((x) => readNote(x)!);
export const SHARP = spellAll('C C# D D# E F F# G G# A A# B');
export const FLAT = spellAll('C Db D Eb E F Gb G Ab A Bb B');
export const COMMON = spellAll('C C# D Eb E F F# G Ab A Bb B');

/** The note a given number of letters and semitones above `root`. */
export function above(root: Note, letters: number, semis: number): Note {
  const letter = mod(root.letter + letters, 7);
  return { letter, acc: mod(pc(root) + semis - NATURAL[letter] + 6) - 6 };
}

/** Replaces a spelling with more than two accidentals. */
export const sane = (n: Note): Note => (Math.abs(n.acc) > 2 ? COMMON[pc(n)] : n);

/** A scale degree such as "b3" or "#11". */
export interface Degree {
  num: number;
  alter: number;
  semis: number;
}

export function degree(s: string): Degree {
  const m = /^(bb|##|b|#)?(\d+)$/.exec(s)!;
  const num = +m[2];
  const alter = accOf(m[1] ?? '');
  const i = (num - 1) % 7;
  return { num, alter, semis: NATURAL[i] + 12 * Math.floor((num - 1) / 7) + alter };
}
export const degreesOf = (s: string) => s.split(' ').map(degree);
export const degreeText = (d: Degree, style: Style = 'symbols') => marks(d.alter, style) + d.num;
export const toneOf = (root: Note, d: Degree) => sane(above(root, d.num - 1, d.semis));

const ORDINALS = [
  'unison',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'octave',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
  'thirteenth',
  'fourteenth',
  'fifteenth',
];
const QUALITY: Record<string, [string, string]> = {
  P: ['Perfect', 'P'],
  M: ['Major', 'M'],
  m: ['Minor', 'm'],
  A: ['Augmented', 'A'],
  d: ['Diminished', 'd'],
  AA: ['Doubly augmented', 'AA'],
  dd: ['Doubly diminished', 'dd'],
};

/** Names an interval from its number (1 = unison) and semitones. */
export function interval(num: number, semis: number) {
  const i = (num - 1) % 7;
  const diff = semis - (NATURAL[i] + 12 * Math.floor((num - 1) / 7));
  const perfect = i === 0 || i === 3 || i === 4;
  const table: Record<number, string> = perfect
    ? { [-2]: 'dd', [-1]: 'd', 0: 'P', 1: 'A', 2: 'AA' }
    : { [-3]: 'dd', [-2]: 'd', [-1]: 'm', 0: 'M', 1: 'A', 2: 'AA' };
  const q = table[diff];
  const ord = ORDINALS[num - 1] ?? `${num}th`;
  if (!q) return { name: `Interval of ${semis} semitones`, short: `${semis} st`, quality: '' };
  const [word, code] = QUALITY[q];
  return { name: `${word} ${ord}`, short: `${code}${num}`, quality: word };
}

export interface Key {
  tonic: Note;
  minor: boolean;
}

export function readKey(text: string): Key | null {
  const m = /^([A-Ga-g](?:##|bb|#|b|x)?)\s*-?\s*(major|maj|minor|min|m|M)?$/i.exec(
    plain(text.trim()),
  );
  if (!m) return null;
  const tonic = readNote(m[1][0] + m[1].slice(1).toLowerCase());
  if (!tonic) return null;
  const q = m[2] ?? '';
  return { tonic, minor: q === 'm' || /^min/i.test(q) };
}

export function keyOf(text: string, field: string): Key {
  const k = readKey(text);
  if (!k)
    refuse(`"${text.trim().slice(0, 20)}" isn't a key. Use a name such as G, Bb, or F#m.`, field);
  return k;
}

export const keyName = (k: Key, style: Style = 'symbols') =>
  `${name(k.tonic, style)} ${k.minor ? 'minor' : 'major'}`;

/** Sharps (positive) or flats (negative) in the key signature. */
export const signature = (k: Key) => fifthsOf(k.tonic) - (k.minor ? 3 : 0);
export const keyFromSignature = (s: number, minor: boolean): Key => ({
  tonic: fromFifths(s + (minor ? 3 : 0)),
  minor,
});

/** The usual spelling of a key: the one with fewer accidentals, sharps on a tie. */
export function usualKey(pitch: number, minor: boolean): Key {
  const s = mod((minor ? pitch + 3 : pitch) * 7 + 5) - 5;
  return keyFromSignature(s, minor);
}

export function signatureText(s: number) {
  if (!s) return 'No sharps or flats';
  const n = Math.abs(s);
  return `${n} ${s > 0 ? 'sharp' : 'flat'}${n === 1 ? '' : 's'}`;
}

/** Spells a pitch to suit a key signature. */
export function inKey(pitch: number, sig: number): Note {
  // A window of twelve fifths around the signature's seven.
  const lo = Math.max(-6, Math.min(0, sig < 0 ? Math.min(sig - 3, -4) : sig - 4));
  const k = lo + mod(pitch * 7 - lo);
  return fromFifths(k);
}

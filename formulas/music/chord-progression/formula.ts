import { check, defineFormula, f, refuse } from 'formulast';
import {
  chord,
  chordName,
  knownType,
  readChord,
  readSuffix,
  splitBass,
  styled,
  tones,
} from '../_shared/chords';
import {
  above,
  type Degree,
  type Key,
  keyName,
  keyOf,
  marks,
  mod,
  NATURAL,
  type Note,
  name,
  pc,
  plain,
  sane,
} from '../_shared/theory';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

interface Step {
  index: number;
  /** Semitones from the tonic, 0 to 11. */
  semis: number;
  suffix: string;
  degrees: Degree[];
  bass: { index: number; semis: number } | null;
}

const has = (ds: Degree[], num: number, alter: number) =>
  ds.some((d) => d.num === num && d.alter === alter);

function quality(ds: Degree[]) {
  if (has(ds, 3, -1)) {
    if (has(ds, 5, -1)) return has(ds, 7, -1) ? 'half' : has(ds, 7, 0) ? 'minor' : 'dim';
    return 'minor';
  }
  if (has(ds, 3, 0) && has(ds, 5, 1)) return 'aug';
  return 'major';
}

/** The standard spelling of a suffix, or the one given. */
const canon = (ds: Degree[], raw: string) => knownType(ds)?.symbol ?? raw;

function toRoman(suffix: string, ds: Degree[], index: number, alter: number) {
  const q = quality(ds);
  let r = ROMAN[index];
  let rest = suffix;
  if (q === 'minor' || q === 'dim' || q === 'half') r = r.toLowerCase();
  if (q === 'minor')
    rest = /^mMaj/.test(rest) ? rest.replace(/^mMaj/, 'maj') : rest.replace(/^m/, '');
  else if (q === 'half') rest = `ø${rest.replace(/^m/, '').replace('b5', '')}`;
  else if (q === 'dim')
    rest = rest.startsWith('dim')
      ? rest.replace('dim', '°')
      : `°${rest.replace(/^m/, '').replace('b5', '')}`;
  else if (q === 'aug' && (rest === 'aug' || rest.includes('#5')))
    rest = rest === 'aug' ? '+' : `+${rest.replace('#5', '')}`;
  return marks(alter) + r + styled(rest, 'symbols');
}

function toNashville(suffix: string, index: number, alter: number) {
  const tail = /^\d/.test(suffix) ? `(${suffix})` : suffix;
  return styled(`${marks(alter, 'ascii')}${index + 1}${tail}`, 'symbols');
}

function readStep(t: string, scale: number[], fail: () => never): { index: number; semis: number } {
  const m = /^(bb|##|b|#)?(\d)$/.exec(t);
  if (!m || +m[2] < 1 || +m[2] > 7) fail();
  const index = +m![2] - 1;
  const a = m![1] ?? '';
  const alter = a.startsWith('#') ? a.length : -a.length;
  return { index, semis: mod(scale[index] + alter) };
}

/** In minor, an unmarked vii° or viiø7 stands on the raised seventh degree. */
function base(scale: number[], index: number, ds: Degree[]) {
  const q = quality(ds);
  return scale === MINOR && index === 6 && (q === 'dim' || q === 'half') ? 11 : scale[index];
}

/** Figured-bass inversions: whether the chord is a seventh, and the degree in the bass. */
const FIGURES: Record<string, [boolean, number]> = {
  '64': [false, 5],
  '65': [true, 3],
  '43': [true, 5],
  '42': [true, 7],
};

function parse(text: string, scale: number[], nashville: number[], nested = false): Step {
  const fail = (): never =>
    refuse(
      `Can't read "${text.slice(0, 20)}". Use numerals such as ii7, V/V, bVII, or 6m.`,
      'progression',
    );
  const s = plain(text);
  const roman = /^(bb|##|b(?=[ivIV])|#)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/.exec(s);
  if (roman) {
    const [, a = '', num, tail] = roman;
    const upper = num === num.toUpperCase();
    const index = ROMAN.indexOf(num.toUpperCase());
    const alter = a.startsWith('#') ? a.length : -a.length;
    const figured = /^(°|º|o|dim|ø|Ø|∅)?(6\/?[45]|4\/?[23])(?:\/(.*))?$/.exec(tail);
    const figure = figured ? FIGURES[figured[2].replace('/', '')] : null;
    const [body, target] = figured
      ? [(figured[1] ?? '') + (figure![0] ? '7' : ''), figured[3] ?? null]
      : splitBass(tail);
    if (target !== null && (nested || /^[b#]*\d/.test(target))) fail();
    let suffix = body.replace(/^\((.*)\)$/, '$1');
    if (!upper) {
      if (/^(°|º|o|dim)/.test(suffix)) suffix = suffix.replace(/^(°|º|o|dim)/, 'dim');
      else if (/^(ø|Ø|∅)/.test(suffix)) suffix = suffix.replace(/^(ø|Ø|∅)7?/, 'm7b5');
      else if (/^(maj|M|Δ|∆|\^)/.test(suffix)) suffix = `m${suffix}`;
      else if (!/^m/.test(suffix)) suffix = `m${suffix}`;
    } else if (/^\+/.test(suffix) && /\d/.test(suffix)) suffix = `${suffix.slice(1)}#5`;
    const degrees = readSuffix(suffix);
    if (!degrees) fail();
    let semis = mod((alter ? scale[index] : base(scale, index, degrees!)) + alter);
    let idx = index;
    if (target !== null) {
      const t = parse(target, scale, nashville, true);
      semis = mod(t.semis + NATURAL[index] + alter);
      idx = (t.index + index) % 7;
    }
    const low = figure && degrees!.find((d) => d.num === figure[1]);
    return {
      index: idx,
      semis,
      suffix: canon(degrees!, suffix),
      degrees: degrees!,
      bass: low ? { index: (idx + low.num - 1) % 7, semis: mod(semis + low.semis) } : null,
    };
  }
  const n = /^(bb|##|b|#)?([1-7])(.*)$/.exec(s);
  if (!n) fail();
  const [, a = '', num, tail] = n!;
  const [body, low] = splitBass(tail);
  const degrees = readSuffix(body.replace(/^(°|º|o)/, 'dim'));
  if (!degrees) fail();
  return {
    ...readStep(a + num, nashville, fail),
    suffix: canon(degrees!, body),
    degrees: degrees!,
    bass: low === null ? null : readStep(low, nashville, fail),
  };
}

/** Splits a hyphenated chain such as I-IV-V, C-G-Am, or 1-4-5, keeping C-7 and 2-7 whole. */
function unchain(t: string, names: boolean): string[] {
  const s = plain(t);
  if (names) {
    if (readChord(s, true)) return [t];
    return s.split(/(?<=[\w)°ø+Δ∆^])-(?=[A-Ga-g])/);
  }
  if (/^[b#]*[ivIV]/.test(s)) return s.split(/(?<=[\w)°øØ∅+Δ∆^])-(?=[b#]*[ivIV])/);
  const m = /^([b#]*[1-7])-(.+)$/.exec(s);
  // One hyphen before an extension is the Nashville sign for minor.
  if (m && /^(6|7|9|11|13)/.test(m[2]) && !/-\(?[b#]*[1-7]/.test(m[2].replace(/-(9|11|13)/g, '')))
    return [t];
  return s.split(/(?<=[\w)°ø+Δ∆^])-(?=[b#]*[1-7])/);
}

const off = (semis: number, base: number) => mod(semis - base + 6) - 6;

/** Where a root sits in the key, following the spelling it was given. */
function place(root: Note, k: Key, scale: number[]) {
  const semis = mod(pc(root) - pc(k.tonic));
  let index = mod(root.letter - k.tonic.letter, 7);
  if (Math.abs(off(semis, scale[index])) > 1) {
    index = scale.indexOf(semis);
    if (index < 0) index = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6][semis];
  }
  return { index, semis };
}

export default defineFormula({
  title: 'Chord progression',
  summary:
    'Converts a chord progression between Roman numerals, Nashville numbers, and chord names in any key.',
  about:
    'Roman numerals and Nashville numbers name chords by their place in the key, so one chart works in every key. Uppercase numerals are major and lowercase minor, ° is diminished, ø7 half-diminished, and + augmented. V/V and vii°/ii are secondary chords. Figured inversions such as I6/4, V6/5, V4/3, and V4/2 set the bass note, while a bare I6 reads as a sixth chord. In a minor key, Roman numerals count from the natural minor scale by default, so VI in A minor is F and VII is G. The exception is vii° or viiø7, which stands on the raised seventh, G♯ in A minor. Choose the major-scale convention to read and write ♭VI instead. Nashville numbers always count from the major scale, and many players chart minor songs from the relative major, where Am is 6m. A minus sign also marks minor, as in 6- or 2-7, while a chain such as 1-4-5 separates chords. A slash after a number marks the bass note.',
  tags: [
    'nashville number system',
    'roman numeral analysis',
    'chord progression',
    'what are the chords in this key',
    'number chart',
    'secondary dominant',
    'music theory',
    'harmony',
    'chord chart',
  ],
  sources: [
    { title: 'Chas Williams, The Nashville Number System' },
    { title: 'Stefan Kostka and Dorothy Payne, Tonal Harmony' },
    {
      title: 'Open Music Theory, Roman Numerals',
      url: 'https://viva.pressbooks.pub/openmusictheory/chapter/roman-numerals/',
    },
  ],
  inputs: {
    musicKey: f.text({ label: 'Key', maxLength: 16, help: 'Such as G, Eb, or Am.' }),
    from: f.choice({
      label: 'Progression is written as',
      options: { numerals: 'Roman numerals or numbers', chords: 'Chord names' },
      default: 'numerals',
    }),
    progression: f.text({
      label: 'Numerals or numbers',
      maxLength: 600,
      default: 'I V vi IV',
      when: { from: 'numerals' },
      help: 'Such as ii7 V7 Imaj7, bVI bVII I, V/V, or 1 5 6m 4.',
    }),
    chords: f.text({
      label: 'Chords',
      maxLength: 600,
      default: 'C G/B Am F',
      when: { from: 'chords' },
      help: 'Separate chords with spaces.',
    }),
    minorStyle: f.choice({
      label: 'Roman numerals in minor keys',
      options: { natural: 'From natural minor (VI)', major: 'From the major scale (♭VI)' },
      default: 'natural',
      advanced: true,
    }),
  },
  outputs: {
    chordLine: f.text({ label: 'Chords' }),
    romanLine: f.text({ label: 'Roman numerals' }),
    numberLine: f.text({ label: 'Nashville numbers' }),
    named: f.text({ label: 'Key' }),
    table: f.table({
      label: 'Progression',
      columns: {
        chord: f.text({ label: 'Chord' }),
        roman: f.text({ label: 'Roman' }),
        number: f.text({ label: 'Number' }),
        notes: f.text({ label: 'Notes' }),
      },
    }),
  },
  headline: { from: { chords: 'romanLine' } },
  compute: ({ musicKey, from, progression, chords, minorStyle }) => {
    const k = keyOf(musicKey, 'musicKey');
    const scale = k.minor && minorStyle === 'natural' ? MINOR : NATURAL;
    const field = from === 'chords' ? 'chords' : 'progression';
    const items = (from === 'chords' ? chords : progression)
      .replace(/\([^()\s]*\)/g, (g) => g.replace(/,/g, ''))
      .split(/[\s,|–—]+/)
      .filter((t) => t && t !== '-')
      .flatMap((t) => unchain(t, from === 'chords'));
    check(items.length, 'Enter at least one chord.', field);
    check(items.length <= 100, 'Enter at most 100 chords.', field);
    const at = (p: { index: number; semis: number }) => sane(above(k.tonic, p.index, p.semis));
    const table = items.map((t) => {
      let step: Step;
      let root: Note;
      let bass: Note | null;
      if (from === 'chords') {
        const c = chord(t, 'chords');
        root = c.root;
        bass = c.bass;
        step = {
          ...place(root, k, scale),
          suffix: canon(c.degrees, c.suffix),
          degrees: c.degrees,
          bass: bass ? place(bass, k, NATURAL) : null,
        };
      } else {
        step = parse(t, scale, NATURAL);
        root = at(step);
        bass = step.bass ? at(step.bass) : null;
      }
      const alter = off(step.semis, base(scale, step.index, step.degrees));
      let number = toNashville(step.suffix, step.index, off(step.semis, NATURAL[step.index]));
      if (step.bass)
        number += `/${marks(off(step.bass.semis, NATURAL[step.bass.index]))}${step.bass.index + 1}`;
      return {
        chord: chordName(root, step.suffix, bass),
        roman: toRoman(step.suffix, step.degrees, step.index, alter),
        number,
        notes: tones(root, step.degrees)
          .map((n) => name(n))
          .join(' '),
      };
    });
    return {
      chordLine: table.map((r) => r.chord).join(' '),
      romanLine: table.map((r) => r.roman).join(' '),
      numberLine: table.map((r) => r.number).join(' '),
      named: keyName(k),
      table,
    };
  },
  examples: [
    {
      title: 'Pop progression in G',
      inputs: { musicKey: 'G', progression: 'I V vi IV' },
      outputs: { chordLine: 'G D Em C', numberLine: '1 5 6m 4' },
    },
    {
      title: 'Jazz ii–V–I in B flat',
      inputs: { musicKey: 'Bb', progression: 'ii7 V7 Imaj7' },
      outputs: { chordLine: 'Cm7 F7 B♭maj7', numberLine: '2m7 5(7) 1maj7' },
    },
    {
      title: 'Secondary dominant',
      inputs: { musicKey: 'C', progression: 'I vi V7/V V7 vii°' },
      outputs: { chordLine: 'C Am D7 G7 Bdim', romanLine: 'I vi II7 V7 vii°' },
    },
    {
      title: 'Nashville numbers',
      inputs: { musicKey: 'D', progression: '1 5/7 6m 4 b7' },
      outputs: { chordLine: 'D A/C♯ Bm G C', romanLine: 'I V vi IV ♭VII' },
    },
    {
      title: 'Analyze chords in A minor',
      inputs: { musicKey: 'Am', from: 'chords', chords: 'Am F C G E7 Bm7b5' },
      outputs: { romanLine: 'i VI III VII V7 iiø7', numberLine: '1m ♭6 ♭3 ♭7 5(7) 2m7♭5' },
    },
    {
      title: 'Minor with major-based numerals',
      inputs: { musicKey: 'Am', progression: 'i bVI bIII bVII', minorStyle: 'major' },
      outputs: { chordLine: 'Am F C G' },
    },
    {
      title: 'Leading-tone chord in minor',
      inputs: { musicKey: 'Am', progression: 'i iv vii°7 i' },
      outputs: { chordLine: 'Am Dm G♯dim7 Am', romanLine: 'i iv vii°7 i' },
    },
    {
      title: 'Nashville minor sevenths',
      inputs: { musicKey: 'C', progression: '2-7 5(7) 1maj7' },
      outputs: { chordLine: 'Dm7 G7 Cmaj7' },
    },
    {
      title: 'Figured-bass inversions',
      inputs: { musicKey: 'C', progression: 'V6/5 I I6/4 V7 I' },
      outputs: { chordLine: 'G7/B C C/G G7 C' },
    },
  ],
  refusals: [
    { inputs: { musicKey: 'C', progression: 'I X' }, message: "Can't read" },
    { inputs: { musicKey: 'C', progression: 'V7/5' }, message: "Can't read" },
  ],
});

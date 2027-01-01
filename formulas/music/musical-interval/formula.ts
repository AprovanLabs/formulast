import { check, defineFormula, f, refuse } from 'formulast';
import { above, interval, mod, NATURAL, type Note, name, note, plain } from '../_shared/theory';

const WORDS = [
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
const SOUNDS = [
  'Perfect unison',
  'Minor second',
  'Major second',
  'Minor third',
  'Major third',
  'Perfect fourth',
  'Tritone',
  'Perfect fifth',
  'Minor sixth',
  'Major sixth',
  'Minor seventh',
  'Major seventh',
];

function readInterval(text: string) {
  const t = plain(text.trim());
  let q: string;
  let num: number;
  const short = /^(AA|dd|aug|dim|maj|min|P|M|m|A|d|\+|°|o)\s*(\d{1,2})$/.exec(t);
  const long =
    /^(doubly augmented|doubly diminished|perfect|major|minor|augmented|diminished|perf|maj|min|aug|dim)\s+(\w+)$/i.exec(
      t,
    );
  const codes: Record<string, string> = {
    perfect: 'P',
    perf: 'P',
    major: 'M',
    maj: 'M',
    minor: 'm',
    min: 'm',
    augmented: 'A',
    aug: 'A',
    '+': 'A',
    diminished: 'd',
    dim: 'd',
    '°': 'd',
    o: 'd',
    'doubly augmented': 'AA',
    'doubly diminished': 'dd',
  };
  if (/^tritone$/i.test(t)) {
    q = 'A';
    num = 4;
  } else if (short) {
    q = codes[short[1]] ?? short[1];
    num = +short[2];
  } else if (long) {
    q = codes[long[1].toLowerCase()];
    const w = long[2].toLowerCase();
    num = w === 'prime' || w === 'first' ? 1 : w === 'eighth' ? 8 : WORDS.indexOf(w) + 1;
    if (!num && /^\d{1,2}(st|nd|rd|th)?$/.test(w)) num = parseInt(w, 10);
  } else refuse('Enter an interval such as M3, P5, m7, A4, d5, or "major sixth".', 'size');
  check(num >= 1 && num <= 22, 'Use an interval number from 1 to 22.', 'size');
  const i = (num - 1) % 7;
  const perfect = i === 0 || i === 3 || i === 4;
  const shift: Record<string, number> = perfect
    ? { P: 0, A: 1, d: -1, AA: 2, dd: -2 }
    : { M: 0, m: -1, A: 1, d: -2, AA: 2, dd: -3 };
  check(
    shift[q] !== undefined,
    perfect
      ? 'Unisons, fourths, fifths, and octaves are perfect, augmented, or diminished.'
      : 'Seconds, thirds, sixths, and sevenths are major, minor, augmented, or diminished.',
    'size',
  );
  check(!(num === 1 && shift[q] < 0), 'A unison can’t be diminished.', 'size');
  return { num, semis: NATURAL[i] + 12 * Math.floor((num - 1) / 7) + shift[q] };
}

const abs = (n: Note & { octave: number | null }) => ({
  d: n.octave! * 7 + n.letter,
  s: n.octave! * 12 + NATURAL[n.letter] + n.acc,
});

export default defineFormula({
  title: 'Musical interval',
  summary: 'Names the interval between two notes, or finds the note an interval away from another.',
  about:
    'An interval’s number counts letter names and its quality depends on the semitones, so C to D♯ is an augmented second while C to E♭ is a minor third, though they sound alike on a piano. Without octaves the interval is measured upward within one octave. Add octaves, as in C4 to E5, to get compound intervals and direction. Inverting an interval turns it upside down within the octave: the numbers add to nine, major becomes minor, and augmented becomes diminished.',
  tags: [
    'intervals',
    'what interval is this',
    'music theory',
    'semitones',
    'half steps',
    'interval inversion',
    'perfect fifth',
    'ear training',
  ],
  sources: [
    {
      title: 'Open Music Theory, "Intervals"',
      url: 'https://viva.pressbooks.pub/openmusictheory/',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Find',
      options: { name: 'The interval between two notes', note: 'The note an interval away' },
      default: 'name',
    }),
    start: f.text({ label: 'First note', maxLength: 8, help: 'Such as C or F#4.' }),
    end: f.text({
      label: 'Second note',
      maxLength: 8,
      default: 'G',
      when: { mode: 'name' },
    }),
    size: f.text({
      label: 'Interval',
      maxLength: 32,
      default: 'M3',
      when: { mode: 'note' },
      help: 'Such as M3, m6, P5, A4, d7, or "minor third".',
    }),
    direction: f.choice({
      label: 'Direction',
      options: { up: 'Up', down: 'Down' },
      default: 'up',
      when: { mode: 'note' },
    }),
  },
  outputs: {
    intervalName: f.text({ label: 'Interval' }),
    found: f.optional(f.text({ label: 'Note' })),
    short: f.text({ label: 'Abbreviation' }),
    semitones: f.integer({ label: 'Semitones' }),
    motion: f.optional(f.text({ label: 'Direction' })),
    simple: f.optional(f.text({ label: 'Simple interval' })),
    inversion: f.optional(f.text({ label: 'Inversion' })),
    sounds: f.optional(f.text({ label: 'Sounds like' })),
  },
  headline: { mode: { note: 'found' } },
  compute: ({ mode, start, end, size, direction }) => {
    const a = note(start, 'start');
    let num: number;
    let semis: number;
    let found: string | null = null;
    let motion: string | null = null;
    if (mode === 'name') {
      const b = note(end, 'end');
      check(
        (a.octave === null) === (b.octave === null),
        'Give both notes an octave, or neither.',
        'end',
      );
      if (a.octave === null) {
        let steps = mod(b.letter - a.letter, 7);
        semis =
          NATURAL[b.letter] + (b.letter < a.letter ? 12 : 0) - NATURAL[a.letter] + b.acc - a.acc;
        if (semis < 0) {
          steps += 7;
          semis += 12;
        }
        num = steps + 1;
      } else {
        const x = abs(a);
        const y = abs(b);
        const down = y.s < x.s || (y.s === x.s && y.d < x.d);
        const [lo, hi] = down ? [y, x] : [x, y];
        check(
          hi.d >= lo.d,
          'These spellings cross over, so they have no standard interval name.',
          'end',
        );
        num = hi.d - lo.d + 1;
        semis = hi.s - lo.s;
        motion = x.s === y.s && x.d === y.d ? 'Same note' : down ? 'Descending' : 'Ascending';
      }
    } else {
      ({ num, semis } = readInterval(size));
      const sign = direction === 'up' ? 1 : -1;
      const r = above(a, sign * (num - 1), sign * semis);
      check(
        Math.abs(r.acc) <= 2,
        'That note would need more than two sharps or flats. Respell the first note.',
        'start',
      );
      const oct = a.octave === null ? '' : String(Math.floor((abs(a).d + sign * (num - 1)) / 7));
      found = name(r) + oct;
      motion = direction === 'up' ? 'Ascending' : 'Descending';
    }
    const iv = interval(num, semis);
    check(iv.quality, 'These notes are too far apart in spelling for a standard interval name.');
    const octaves = Math.floor((num - 1) / 7);
    const keep = num > 8 && (num - 1) % 7 === 0 ? octaves - 1 : octaves;
    const sn = num - 7 * keep;
    const ss = semis - 12 * keep;
    const simple = interval(sn, ss);
    const inv = ss >= 0 && ss <= 12 ? interval(9 - sn, 12 - ss) : null;
    const heard = SOUNDS[mod(semis)];
    const usual = mod(ss) === 0 ? (sn === 8 ? 'Perfect octave' : 'Perfect unison') : heard;
    const alias = heard === 'Tritone' ? ['A4', 'd5'].includes(simple.short) : simple.name === usual;
    return {
      intervalName: num > 15 ? `${simple.name} plus ${keep} octaves` : iv.name,
      found,
      short: iv.short,
      semitones: semis,
      motion,
      simple: num > 8 ? simple.name : null,
      inversion: inv?.quality && inv.short !== 'd1' ? inv.name : null,
      sounds: alias ? null : usual,
    };
  },
  examples: [
    {
      title: 'C up to A',
      inputs: { start: 'C', end: 'A' },
      outputs: { intervalName: 'Major sixth', semitones: 9, inversion: 'Minor third' },
    },
    {
      title: 'C to D sharp',
      inputs: { start: 'C', end: 'D#' },
      outputs: { intervalName: 'Augmented second', short: 'A2', sounds: 'Minor third' },
    },
    {
      title: 'Compound interval',
      inputs: { start: 'C4', end: 'E5' },
      outputs: { intervalName: 'Major tenth', semitones: 16, simple: 'Major third' },
    },
    {
      title: 'Descending',
      inputs: { start: 'G4', end: 'B3' },
      outputs: { intervalName: 'Minor sixth', motion: 'Descending' },
    },
    {
      title: 'A perfect fifth above E flat',
      inputs: { mode: 'note', start: 'Eb', size: 'P5' },
      outputs: { found: 'B♭', semitones: 7 },
    },
    {
      title: 'A minor third below D4',
      inputs: { mode: 'note', start: 'D4', size: 'minor third', direction: 'down' },
      outputs: { found: 'B3' },
    },
  ],
  refusals: [
    { inputs: { mode: 'note', start: 'C', size: 'M5' }, message: 'perfect' },
    { inputs: { start: 'C4', end: 'E' }, message: 'octave' },
  ],
});

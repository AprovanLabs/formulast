import { defineFormula, f } from 'formulast';
import { chord, chordName } from '../_shared/chords';
import { COMMON, keyName, keyOf, mod, type Note, name, pc } from '../_shared/theory';

/** Keys commonly played with open chords. */
const OPEN_MAJOR = ['C', 'A', 'G', 'E', 'D'];
const OPEN_MINOR = ['Em', 'Am', 'Dm'];

const fam = (s: string) => keyOf(s, 'musicKey');
const shapeName = (p: number, minor: boolean) => name(COMMON[p]) + (minor ? 'm' : '');

export default defineFormula({
  title: 'Capo position',
  summary: 'Finds where to put a capo so a song in any key can be played with open chord shapes.',
  about:
    'Each fret of capo raises every string by a semitone, so open shapes sound higher. Give the key the song sounds in to see which open shapes work at each fret, or give the shapes you know to see where to clamp the capo. The suggestion is the lowest fret that uses one of the common open families: C, A, G, E, and D for major keys and Em, Am, and Dm for minor. Add the song’s chords to see them rewritten as shapes. For a guitar tuned down a half step, set the tuning offset to −1.',
  tags: [
    'capo chart',
    'capo',
    'where do i put the capo',
    'guitar',
    'transpose chords',
    'open chords',
    'chord shapes',
    'ukulele',
  ],
  inputs: {
    musicKey: f.text({
      label: 'Key the song sounds in',
      maxLength: 16,
      help: 'Such as Bb, Eb, or F#m.',
    }),
    shape: f.optional(
      f.text({
        label: 'Shapes you want to play',
        maxLength: 16,
        help: 'Optional, such as G or Am. Leave blank for a suggestion.',
      }),
    ),
    chords: f.optional(
      f.text({
        label: 'Chords in the song',
        maxLength: 400,
        help: 'Optional. Sounding chords, separated by spaces.',
      }),
    ),
    highest: f.integer({ label: 'Highest fret to consider', min: 1, max: 12, default: 9 }),
    tuning: f.integer({
      label: 'Tuning offset',
      unit: 'semitones',
      min: -5,
      max: 5,
      default: 0,
      advanced: true,
      help: '−1 for E♭ standard, −2 for D standard.',
    }),
  },
  outputs: {
    answer: f.text({ label: 'Capo' }),
    fret: f.integer({ label: 'Capo fret' }),
    shapes: f.text({ label: 'Shapes to play' }),
    played: f.optional(f.text({ label: 'Chords as shapes' })),
    others: f.list({ label: 'Other easy positions', of: f.text({ label: 'Position' }) }),
    sounding: f.text({ label: 'Sounding key' }),
    table: f.table({
      label: 'Every capo position',
      columns: {
        at: f.integer({ label: 'Fret' }),
        family: f.text({ label: 'Shapes' }),
        open: f.text({ label: 'Open chords' }),
      },
    }),
  },
  compute: ({ musicKey, shape, chords, highest, tuning }) => {
    const k = keyOf(musicKey, 'musicKey');
    const target = mod(pc(k.tonic) - tuning);
    const fams = (k.minor ? OPEN_MINOR : OPEN_MAJOR).map(fam);
    const easy = (p: number) => fams.some((x) => pc(x.tonic) === p);
    const shapeAt = (fr: number) => mod(target - fr);
    let fret = 0;
    let chosen: Note | null = null;
    if (shape?.trim()) {
      chosen = keyOf(shape, 'shape').tonic;
      fret = mod(target - pc(chosen));
    } else {
      for (let fr = 0; fr <= 11; fr++)
        if (easy(shapeAt(fr))) {
          fret = fr;
          break;
        }
    }
    const sp = shapeAt(fret);
    const famNote = chosen ?? COMMON[sp];
    const label = name(famNote) + (k.minor ? 'm' : '');
    const list = (chords ?? '').split(/[\s,|]+/).filter(Boolean);
    const shift = (n: Note) => COMMON[mod(pc(n) - tuning - fret)];
    const played = list.length
      ? list
          .map((t) => {
            const c = chord(t, 'chords');
            return chordName(shift(c.root), c.suffix, c.bass ? shift(c.bass) : null);
          })
          .join(' ')
      : null;
    const table = Array.from({ length: Math.max(highest, fret) + 1 }, (_, fr) => {
      const p = shapeAt(fr);
      return {
        at: fr,
        family: shapeName(p, k.minor),
        open: easy(p) ? 'Easy open shapes' : 'Mostly barre chords',
      };
    });
    return {
      answer: fret === 0 ? `No capo, ${label} shapes` : `Fret ${fret}, ${label} shapes`,
      fret,
      shapes: label,
      played,
      others: table
        .filter((r) => r.at !== fret && easy(shapeAt(r.at)))
        .map((r) => `${r.family} at fret ${r.at}`),
      sounding: keyName(k),
      table,
    };
  },
  examples: [
    {
      title: 'B flat major',
      inputs: { musicKey: 'Bb', chords: 'Bb F Gm Eb' },
      outputs: { fret: 1, shapes: 'A', played: 'A E F♯m D' },
    },
    {
      title: 'B flat with G shapes',
      inputs: { musicKey: 'Bb', shape: 'G', chords: 'Bb F Gm Eb' },
      outputs: { fret: 3, played: 'G D Em C' },
    },
    {
      title: 'F sharp minor',
      inputs: { musicKey: 'F#m' },
      outputs: { answer: 'Fret 2, Em shapes' },
    },
    {
      title: 'Already an open key',
      inputs: { musicKey: 'D' },
      outputs: { fret: 0, answer: 'No capo, D shapes' },
    },
    {
      title: 'Half step down',
      inputs: { musicKey: 'Eb', tuning: -1 },
      outputs: { fret: 0, shapes: 'E' },
    },
  ],
  refusals: [{ inputs: { musicKey: 'H' }, message: "isn't a key" }],
});

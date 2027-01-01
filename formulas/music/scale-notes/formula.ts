import { defineFormula, f } from 'formulast';
import {
  COMMON,
  degreesOf,
  degreeText,
  FLAT,
  interval,
  mod,
  type Note,
  name,
  note,
  pc,
  SHARP,
  toneOf,
} from '../_shared/theory';

const SCALES = {
  major: ['Major (Ionian)', '1 2 3 4 5 6 7'],
  minor: ['Natural minor (Aeolian)', '1 2 b3 4 5 b6 b7'],
  harmonicMinor: ['Harmonic minor', '1 2 b3 4 5 b6 7'],
  melodicMinor: ['Melodic minor (ascending)', '1 2 b3 4 5 6 7'],
  dorian: ['Dorian', '1 2 b3 4 5 6 b7'],
  phrygian: ['Phrygian', '1 b2 b3 4 5 b6 b7'],
  lydian: ['Lydian', '1 2 3 #4 5 6 7'],
  mixolydian: ['Mixolydian', '1 2 3 4 5 6 b7'],
  locrian: ['Locrian', '1 b2 b3 4 b5 b6 b7'],
  majorPentatonic: ['Major pentatonic', '1 2 3 5 6'],
  minorPentatonic: ['Minor pentatonic', '1 b3 4 5 b7'],
  blues: ['Minor blues', '1 b3 4 b5 5 b7'],
  majorBlues: ['Major blues', '1 2 b3 3 5 6'],
  lydianDominant: ['Lydian dominant', '1 2 3 #4 5 6 b7'],
  altered: ['Altered (super Locrian)', '1 b2 b3 b4 b5 b6 b7'],
  locrian2: ['Locrian ♮2', '1 2 b3 4 b5 b6 b7'],
  mixolydianB6: ['Mixolydian ♭6', '1 2 3 4 5 b6 b7'],
  phrygianDominant: ['Phrygian dominant', '1 b2 3 4 5 b6 b7'],
  harmonicMajor: ['Harmonic major', '1 2 3 4 5 b6 7'],
  hungarianMinor: ['Hungarian minor', '1 2 b3 #4 5 b6 7'],
  doubleHarmonic: ['Double harmonic major', '1 b2 3 4 5 b6 7'],
  dorian4: ['Dorian ♯4 (Ukrainian Dorian)', '1 2 b3 #4 5 6 b7'],
  wholeTone: ['Whole tone', '1 2 3 #4 #5 b7'],
  halfWhole: ['Half-whole diminished', '1 b2 b3 3 #4 5 6 b7'],
  wholeHalf: ['Whole-half diminished', '1 2 b3 4 b5 b6 6 7'],
  bebopDominant: ['Bebop dominant', '1 2 3 4 5 6 b7 7'],
  bebopMajor: ['Bebop major', '1 2 3 4 5 #5 6 7'],
  hirajoshi: ['Hirajoshi', '1 2 b3 5 b6'],
  inSen: ['In sen', '1 b2 4 5 b7'],
  egyptian: ['Suspended pentatonic (Egyptian)', '1 2 4 5 b7'],
  chromatic: ['Chromatic', '1 b2 2 b3 3 4 #4 5 b6 6 b7 7'],
} as const;
type Id = keyof typeof SCALES;

const options = Object.fromEntries(Object.entries(SCALES).map(([k, v]) => [k, v[0]])) as Record<
  Id,
  string
>;

const PARENTS: { id: Id; modes: (string | null)[] }[] = [
  {
    id: 'major',
    modes: ['Ionian', 'Dorian', 'Phrygian', 'Lydian', 'Mixolydian', 'Aeolian', 'Locrian'],
  },
  {
    id: 'melodicMinor',
    modes: [
      'Melodic minor',
      'Dorian ♭2',
      'Lydian augmented',
      'Lydian dominant',
      'Mixolydian ♭6',
      'Locrian ♮2',
      'Altered',
    ],
  },
  {
    id: 'harmonicMinor',
    modes: [null, 'Locrian ♮6', 'Ionian ♯5', 'Dorian ♯4', 'Phrygian dominant', 'Lydian ♯2', null],
  },
];

const stepsOf = (id: Id) => degreesOf(SCALES[id][1]).map((d) => d.semis);
const STEP: Record<number, string> = { 1: 'H', 2: 'W', 3: 'W+H', 4: 'W+W' };

export default defineFormula({
  title: 'Scale notes',
  summary: 'Lists the notes, steps, and intervals of a scale or mode in any key.',
  about:
    'Pick a root and a scale to see how it is spelled. Seven-note scales use each letter once, so F♯ major ends on E♯ and E♭ minor includes C♭. In the step pattern, W is a whole step and H a half step. Melodic minor is given in its ascending form, which jazz uses in both directions; classical players descend on natural minor. Modes also show the parent scale they come from. Spellings of scales with more or fewer than seven notes vary between books.',
  tags: [
    'scales',
    'modes',
    'what notes are in this scale',
    'music theory',
    'pentatonic',
    'dorian',
    'mixolydian',
    'minor scale',
    'blues scale',
    'guitar scales',
  ],
  sources: [{ title: 'Mark Levine, The Jazz Theory Book (Sher Music, 1995)' }],
  inputs: {
    root: f.text({ label: 'Root note', maxLength: 8, help: 'Such as C, F#, or Bb.' }),
    scale: f.choice({ label: 'Scale', options, default: 'major' }),
  },
  outputs: {
    notes: f.text({ label: 'Notes' }),
    steps: f.text({ label: 'Steps' }),
    formula: f.text({ label: 'Formula' }),
    parent: f.optional(f.text({ label: 'Parent scale' })),
    table: f.table({
      label: 'Scale degrees',
      columns: {
        tone: f.text({ label: 'Note' }),
        degree: f.text({ label: 'Degree' }),
        interval: f.text({ label: 'Interval' }),
        semitones: f.integer({ label: 'Semitones' }),
      },
    }),
  },
  compute: ({ root: text, scale }) => {
    const root = note(text, 'root');
    const ds = degreesOf(SCALES[scale][1]);
    const simple = root.acc < 0 ? FLAT : root.acc > 0 ? SHARP : COMMON;
    const ns: Note[] = ds.map((d, i) => {
      if (i === 0) return root;
      if (scale === 'chromatic') return (root.acc < 0 ? FLAT : SHARP)[mod(pc(root) + d.semis)];
      const n = toneOf(root, d);
      return ds.length !== 7 && Math.abs(n.acc) > 1 ? simple[pc(n)] : n;
    });
    const semis = ds.map((d) => d.semis);
    let parent: string | null = null;
    if (ds.length === 7)
      outer: for (const p of PARENTS) {
        const base = stepsOf(p.id);
        for (let k = 0; k < 7; k++) {
          if (!p.modes[k] || (k === 0 && p.id === scale)) continue;
          if (base.every((_, j) => mod(base[(j + k) % 7] - base[k]) === semis[j])) {
            const home = ns[(7 - k) % 7];
            parent = `Mode ${k + 1} of ${name(home)} ${SCALES[p.id][0].split(' (')[0].toLowerCase()}`;
            break outer;
          }
        }
      }
    return {
      notes: ns.map((n) => name(n)).join(' '),
      steps: semis.map((s, i) => STEP[(semis[i + 1] ?? 12) - s]).join(' '),
      formula: ds.map((d) => degreeText(d)).join(' '),
      parent,
      table: ds.map((d, i) => ({
        tone: name(ns[i]),
        degree: degreeText(d),
        interval: i ? interval(d.num, d.semis).name : 'Root',
        semitones: d.semis,
      })),
    };
  },
  examples: [
    {
      title: 'D major',
      inputs: { root: 'D' },
      outputs: { notes: 'D E F♯ G A B C♯', steps: 'W W H W W W H' },
    },
    {
      title: 'E flat minor',
      inputs: { root: 'Eb', scale: 'minor' },
      outputs: { notes: 'E♭ F G♭ A♭ B♭ C♭ D♭', parent: 'Mode 6 of G♭ major' },
    },
    {
      title: 'D Dorian',
      inputs: { root: 'D', scale: 'dorian' },
      outputs: { notes: 'D E F G A B C', parent: 'Mode 2 of C major' },
    },
    {
      title: 'A harmonic minor',
      inputs: { root: 'A', scale: 'harmonicMinor' },
      outputs: { notes: 'A B C D E F G♯', steps: 'W H W W H W+H H' },
    },
    {
      title: 'A minor blues',
      inputs: { root: 'A', scale: 'blues' },
      outputs: { notes: 'A C D E♭ E G' },
    },
    {
      title: 'G altered',
      inputs: { root: 'G', scale: 'altered' },
      outputs: { notes: 'G A♭ B♭ C♭ D♭ E♭ F', parent: 'Mode 7 of A♭ melodic minor' },
    },
  ],
  refusals: [{ inputs: { root: 'Q' }, message: "isn't a note" }],
});

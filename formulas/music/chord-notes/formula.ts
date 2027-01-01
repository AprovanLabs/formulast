import { check, defineFormula, f } from 'formulast';
import { chord, chordName, knownType, TYPES, tones } from '../_shared/chords';
import {
  COMMON,
  type Degree,
  degreeText,
  FLAT,
  interval,
  mod,
  type Note,
  name,
  note,
  pc,
  SHARP,
  sane,
  toneOf,
} from '../_shared/theory';

/** By the degree in the bass. Suspended seconds and fourths stand in for the third. */
const INVERSIONS: Record<number, string> = {
  2: 'First inversion',
  3: 'First inversion',
  4: 'First inversion',
  5: 'Second inversion',
  6: 'Third inversion',
  7: 'Third inversion',
};
const rotate = (mask: number, by: number) => ((mask << by) | (mask >> (12 - by))) & 0xfff;

interface Found {
  root: Note;
  symbol: string;
  label: string;
  degrees: Degree[];
  missing: boolean;
  score: number;
}

function identify(given: Note[]): Found[] {
  const bass = pc(given[0]);
  const mask = given.reduce((m, n) => m | (1 << pc(n)), 0);
  const flats = given.some((n) => n.acc < 0);
  const sharps = given.some((n) => n.acc > 0);
  const fallback = flats && !sharps ? FLAT : sharps && !flats ? SHARP : COMMON;
  const found: Found[] = [];
  for (const g of given) {
    const r = pc(g);
    TYPES.forEach((t, rank) => {
      const full = rotate(t.mask, r);
      let missing = false;
      if (full !== mask) {
        const fifth = t.degrees.find((d) => d.num === 5 && d.alter === 0);
        if (!fifth || t.degrees.length < 4 || (full & ~(1 << mod(r + 7))) !== mask) return;
        missing = true;
      }
      const root = Math.abs(g.acc) > 1 ? fallback[r] : g;
      const at = t.degrees.findIndex((d) => mod(r + d.semis) === bass);
      const penalty = at === 0 ? 0 : at < 4 && t.degrees[at].num <= 7 ? 25 + at * 3 : 60;
      found.push({
        root,
        symbol: t.symbol,
        label: t.label,
        degrees: missing ? t.degrees.filter((d) => d.num !== 5) : t.degrees,
        missing,
        score: rank + penalty + (missing ? 40 : 0),
      });
    });
  }
  return found.sort((a, b) => a.score - b.score);
}

function placement(root: Note, ds: Degree[], bass: Note | null) {
  if (!bass || pc(bass) === pc(root)) return 'Root position';
  const i = ds.findIndex((d) => mod(pc(root) + d.semis) === pc(bass));
  if (i < 0) return `${name(bass)} in the bass, outside the chord`;
  const d = ds[i];
  if (d.num > 7) return `${name(bass)} (the ${d.num}th) in the bass`;
  return INVERSIONS[d.num];
}

export default defineFormula({
  title: 'Chord notes',
  summary: 'Spells out the notes of a chord symbol, or names the chord that a set of notes makes.',
  about:
    'Type a chord symbol such as F#m7, Bbmaj9, G7(b9), Csus4, or D/F# to see its notes and intervals. Switch modes and list notes from the lowest up to find the chords they could be. Several chords can share the same notes, as C6 and Am7 do, so the reading with its root in the bass and the more common chord come first. Chords of four or more notes are also recognized with the fifth left out. A dominant or major thirteenth leaves out the eleventh, as players usually do, and an altered dominant (7alt) is shown with every altered tension.',
  tags: [
    'chord finder',
    'chord identifier',
    'what notes are in this chord',
    'what chord is this',
    'music theory',
    'chords',
    'reverse chord finder',
    'slash chord',
    'harmony',
    'piano',
  ],
  sources: [
    { title: 'Mark Levine, The Jazz Theory Book (Sher Music, 1995)' },
    { title: 'Carl Brandt and Clinton Roemer, Standardized Chord Symbol Notation (1976)' },
  ],
  inputs: {
    mode: f.choice({
      label: 'Start from',
      options: { symbol: 'A chord symbol', notes: 'A set of notes' },
      default: 'symbol',
    }),
    symbol: f.text({
      label: 'Chord symbol',
      maxLength: 32,
      default: 'Cmaj7',
      when: { mode: 'symbol' },
      help: 'Such as Am, F#m7b5, Ebmaj7, G13, or C/E.',
    }),
    given: f.text({
      label: 'Notes, lowest first',
      maxLength: 120,
      default: 'E G C',
      when: { mode: 'notes' },
      help: 'Separate notes with spaces or commas. Octaves such as C4 are allowed.',
    }),
  },
  outputs: {
    notes: f.optional(f.text({ label: 'Notes' })),
    best: f.optional(f.text({ label: 'Most likely chord' })),
    chordLabel: f.text({ label: 'Chord' }),
    position: f.text({ label: 'Inversion' }),
    formula: f.text({ label: 'Formula' }),
    others: f.list({ label: 'Other readings', of: f.text({ label: 'Chord' }) }),
    tones: f.table({
      label: 'Chord tones',
      columns: {
        tone: f.text({ label: 'Note' }),
        degree: f.text({ label: 'Degree' }),
        interval: f.text({ label: 'Interval' }),
        semitones: f.integer({ label: 'Semitones' }),
      },
    }),
    bassNote: f.optional(f.text({ label: 'Bass note' })),
  },
  headline: { mode: { notes: 'best' } },
  compute: ({ mode, symbol, given }) => {
    let root: Note;
    let bass: Note | null;
    let ds: Degree[];
    let label: string;
    let others: string[] = [];
    let best: string | null = null;
    if (mode === 'symbol') {
      const c = chord(symbol, 'symbol');
      ({ root, bass } = c);
      ds = c.degrees;
      const known = knownType(ds);
      label = known ? `${name(root)} ${known.label}` : chordName(root, c.suffix, null);
    } else {
      const all = given
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map((t) => note(t, 'given'));
      const unique = all.filter((n, i) => all.findIndex((m) => pc(m) === pc(n)) === i);
      check(unique.length >= 2, 'Enter at least two different notes.', 'given');
      const found = identify(unique);
      check(
        found.length,
        `No common chord matches these ${unique.length} notes. Try leaving out passing tones.`,
        'given',
      );
      const show = (x: Found) => {
        const low = unique[0];
        const d = x.degrees.find((y) => mod(pc(x.root) + y.semis) === pc(low))!;
        const t = toneOf(x.root, d);
        const odd = Math.abs(t.acc) > 1 || (t.acc !== 0 && low.acc === 0);
        const b = pc(low) === pc(x.root) ? null : odd ? low : t;
        return chordName(x.root, x.symbol, b) + (x.missing ? ' (no 5th)' : '');
      };
      const top = found[0];
      root = top.root;
      ds = top.degrees;
      const low = ds.find((y) => mod(pc(root) + y.semis) === pc(unique[0]))!;
      const t = toneOf(root, low);
      bass = Math.abs(t.acc) > 1 || (t.acc !== 0 && unique[0].acc === 0) ? unique[0] : t;
      label = `${name(root)} ${top.label}`;
      best = show(top);
      others = found.slice(1, 9).map(show);
    }
    const ns = tones(root, ds);
    const outside = bass && !ns.some((n) => pc(n) === pc(bass!)) ? sane(bass) : null;
    const spelled = [...(outside ? [name(outside)] : []), ...ns.map((n) => name(n))].join(' ');
    return {
      notes: mode === 'symbol' ? spelled : null,
      best,
      chordLabel: label,
      position: placement(root, ds, bass),
      formula: ds.map((d) => degreeText(d)).join(' '),
      others,
      tones: ds.map((d, i) => ({
        tone: name(ns[i]),
        degree: degreeText(d),
        interval: d.num === 1 ? 'Root' : interval(d.num, d.semis).name,
        semitones: d.semis,
      })),
      bassNote: bass && pc(bass) !== pc(root) ? name(bass) : null,
    };
  },
  examples: [
    {
      title: 'C major seventh',
      inputs: { symbol: 'Cmaj7' },
      outputs: { notes: 'C E G B', chordLabel: 'C major seventh', position: 'Root position' },
    },
    {
      title: 'E flat minor ninth',
      inputs: { symbol: 'Ebm9' },
      outputs: { notes: 'E♭ G♭ B♭ D♭ F', formula: '1 ♭3 5 ♭7 9' },
    },
    {
      title: 'F sharp diminished seventh',
      inputs: { symbol: 'F#dim7' },
      outputs: { notes: 'F♯ A C E♭' },
    },
    {
      title: 'Slash chord',
      inputs: { symbol: 'D/F#' },
      outputs: { notes: 'D F♯ A', position: 'First inversion' },
    },
    {
      title: 'Seventh in the bass, fifth left out',
      inputs: { symbol: 'C7no5/Bb' },
      outputs: { notes: 'C E B♭', position: 'Third inversion' },
    },
    {
      title: 'Altered tensions',
      inputs: { symbol: 'G7(b9,#11)' },
      outputs: { notes: 'G B D F A♭ C♯' },
    },
    {
      title: 'Name an inverted triad',
      inputs: { mode: 'notes', given: 'E G C' },
      outputs: { best: 'C/E', position: 'First inversion' },
    },
    {
      title: 'Shared notes',
      inputs: { mode: 'notes', given: 'A C E G' },
      outputs: { best: 'Am7', others: ['C6/A'] },
    },
    {
      title: 'Fifth left out',
      inputs: { mode: 'notes', given: 'G B F' },
      outputs: { best: 'G7 (no 5th)' },
    },
  ],
  refusals: [
    { inputs: { symbol: 'H7' }, message: 'chord symbol' },
    { inputs: { mode: 'notes', given: 'C C#' }, message: 'No common chord' },
  ],
});

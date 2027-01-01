import { defineFormula, f } from 'formulast';
import { COMMON, fromFifths, hz, mod, name, note, pc } from '../_shared/theory';

const cents = (r: number) => 1200 * Math.log2(r);
const PURE = cents(3 / 2);
const PYTH = cents(531441 / 524288);
const SYNT = cents(81 / 80);
const SCHISMA = PYTH - SYNT;

const JUST: [number, number][] = [
  [1, 1],
  [16, 15],
  [9, 8],
  [6, 5],
  [5, 4],
  [4, 3],
  [45, 32],
  [3, 2],
  [8, 5],
  [5, 3],
  [9, 5],
  [15, 8],
];

const NAMES = {
  just: 'Five-limit just intonation',
  pythagorean: 'Pythagorean',
  quarter: 'Quarter-comma meantone',
  sixth: 'Sixth-comma meantone',
  werckmeister: 'Werckmeister III',
  kirnberger: 'Kirnberger III',
  vallotti: 'Vallotti',
  young: 'Young II',
  equal: 'Equal temperament',
};
type Id = keyof typeof NAMES;

/**
 * A chain of fifths from `low` upward. `cut(k)` is how many cents the fifth above
 * position k (C = 0, G = 1, F = −1) is narrowed.
 */
function chain(low: number, cut: (k: number) => number) {
  const out: { c: number; k: number }[] = [];
  let c = 0;
  for (let k = low; k < low + 12; k++) {
    out[mod(k * 7)] = { c, k };
    c += PURE - cut(k);
  }
  const zero = out[0].c;
  return out.map((o) => ({ ...o, c: mod(o.c - zero, 1200) }));
}

const within = (k: number, a: number, b: number) => k >= a && k <= b;

function build(id: Id): { c: number; k?: number; ratio?: string }[] {
  switch (id) {
    case 'just':
      return JUST.map(([a, b]) => ({ c: cents(a / b), ratio: `${a}/${b}` }));
    case 'equal':
      return Array.from({ length: 12 }, (_, i) => ({ c: i * 100 }));
    case 'pythagorean':
      return chain(-3, () => 0);
    case 'quarter':
      return chain(-3, () => SYNT / 4);
    case 'sixth':
      return chain(-3, () => SYNT / 6);
    case 'werckmeister':
      return chain(-3, (k) => (within(k, 0, 2) || k === 5 ? PYTH / 4 : 0));
    case 'kirnberger':
      return chain(-3, (k) => (within(k, 0, 3) ? SYNT / 4 : k === 6 ? SCHISMA : 0));
    case 'vallotti':
      return chain(-3, (k) => (within(k, -1, 4) ? PYTH / 6 : 0));
    case 'young':
      return chain(-3, (k) => (within(k, 0, 5) ? PYTH / 6 : 0));
  }
}

export default defineFormula({
  title: 'Tuning temperament',
  summary:
    'Gives the frequency of each note and its offset from equal temperament in historical and just tunings.',
  about:
    'Before equal temperament, keyboards were tuned with some intervals purer than others. The offsets in cents are what a tuner or software instrument asks for. The temperament is built on the chosen root, which is C for the historical layouts. Either that root or A is held at its equal-tempered pitch. Meantone and Pythagorean tunings run from E♭ to G♯ when built on C, leaving a wide or narrow "wolf" fifth between them. Just intonation uses one common five-limit set of ratios; other authors choose 7/4 or 16/9 for the seventh and 25/24 for the second degree. Sixth-comma meantone here narrows fifths by a sixth of the syntonic comma.',
  tags: [
    'temperament',
    'just intonation',
    'meantone',
    'werckmeister',
    'how far off is this tuning',
    'pythagorean tuning',
    'vallotti',
    'microtonal',
    'harpsichord tuning',
    'cents',
  ],
  equation:
    'cents = 1,200 × log₂(ratio)\noffset = cents − 100 × semitones\nfrequency = f₀ × 2^(cents ÷ 1,200)',
  sources: [
    { title: 'J. Murray Barbour, Tuning and Temperament: A Historical Survey (1951)' },
    { title: 'Owen Jorgensen, Tuning (Michigan State University Press, 1991)' },
  ],
  inputs: {
    temperament: f.choice({ label: 'Temperament', options: NAMES, default: 'just' }),
    root: f.text({
      label: 'Root',
      maxLength: 6,
      default: 'C',
      help: 'The note the temperament is built on.',
    }),
    anchor: f.choice({
      label: 'Hold fixed',
      options: { root: 'The root', a: 'A, at the reference pitch' },
      default: 'root',
    }),
    reference: f.number({
      label: 'Reference pitch for A4',
      unit: 'Hz',
      min: 380,
      max: 500,
      default: 440,
    }),
    octave: f.integer({
      label: 'Octave of the root',
      min: 0,
      max: 8,
      default: 4,
      advanced: true,
      help: 'C4 is middle C.',
    }),
  },
  outputs: {
    third: f.number({ label: 'Major third above the root', unit: 'cents', decimals: 2 }),
    fifth: f.number({ label: 'Fifth above the root', unit: 'cents', decimals: 2 }),
    widest: f.text({ label: 'Least pure fifth' }),
    rootHz: f.number({ label: 'Root frequency', unit: 'Hz', decimals: 2 }),
    notes: f.table({
      label: 'Notes',
      columns: {
        tone: f.text({ label: 'Note' }),
        offset: f.number({ label: 'Offset', unit: 'cents', decimals: 2 }),
        freq: f.number({ label: 'Frequency', unit: 'Hz', decimals: 2 }),
        size: f.number({ label: 'Above root', unit: 'cents', decimals: 2 }),
        ratio: f.optional(f.text({ label: 'Ratio' })),
      },
    }),
  },
  compute: ({ temperament, root: text, anchor, reference, octave }) => {
    const r = pc(note(text, 'root'));
    const t = build(temperament);
    const dev = t.map((x, i) => x.c - 100 * i);
    const held = anchor === 'a' ? dev[mod(9 - r)] : 0;
    const midi = (octave + 1) * 12 + r;
    const base = hz(midi, reference) * 2 ** (-held / 1200);
    const label = (i: number) => {
      const k = t[i].k;
      if (i === 0) return name(note(text));
      return name(r === 0 && k !== undefined ? fromFifths(k) : COMMON[mod(r + i)]);
    };
    const fifths = t.map((x, i) => mod(t[(i + 7) % 12].c - x.c, 1200));
    let w = 0;
    fifths.forEach((v, i) => {
      if (Math.abs(v - PURE) > Math.abs(fifths[w] - PURE) + 1e-6) w = i;
    });
    return {
      third: t[4].c,
      fifth: t[7].c,
      widest: `${label(w)}–${label((w + 7) % 12)}, ${fifths[w].toFixed(2)} cents`,
      rootHz: base,
      notes: t.map((x, i) => ({
        tone: `${label(i)}${Math.floor((midi + i) / 12) - 1}`,
        offset: dev[i] - held,
        freq: base * 2 ** (x.c / 1200),
        size: x.c,
        ratio: x.ratio ?? null,
      })),
    };
  },
  examples: [
    {
      title: 'Just intonation on C',
      inputs: { temperament: 'just' },
      outputs: { third: 386.31, fifth: 701.96, widest: 'D–A, 680.45 cents', rootHz: 261.63 },
      tolerance: 0.01,
    },
    {
      title: 'Quarter-comma meantone',
      inputs: { temperament: 'quarter' },
      outputs: { third: 386.31, fifth: 696.58, widest: 'G♯–E♭, 737.64 cents' },
      tolerance: 0.01,
    },
    {
      title: 'Werckmeister III',
      inputs: { temperament: 'werckmeister' },
      outputs: { third: 390.22, fifth: 696.09 },
      tolerance: 0.01,
    },
    {
      title: 'Pythagorean',
      inputs: { temperament: 'pythagorean' },
      outputs: { third: 407.82, widest: 'G♯–E♭, 678.49 cents' },
      tolerance: 0.01,
    },
    {
      title: 'Vallotti anchored on A',
      inputs: { temperament: 'vallotti', anchor: 'a' },
      outputs: {
        third: 392.18,
        rootHz: 262.51,
        notes: [{ offset: 5.87 }, {}, {}, {}, {}, {}, {}, {}, {}, { offset: 0, freq: 440 }, {}, {}],
      },
      tolerance: 0.01,
    },
  ],
  refusals: [{ inputs: { root: 'H' }, message: "isn't a note" }],
});

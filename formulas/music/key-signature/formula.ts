import { check, defineFormula, f } from 'formulast';
import { chordName } from '../_shared/chords';
import {
  above,
  fromFifths,
  type Key,
  keyFromSignature,
  keyName,
  keyOf,
  name,
  pc,
  signature,
  signatureText,
} from '../_shared/theory';

const MAJOR = {
  semis: [0, 2, 4, 5, 7, 9, 11],
  triad: ['', 'm', 'm', '', '', 'm', 'dim'],
  seventh: ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5'],
  roman: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'],
};
const MINOR = {
  semis: [0, 2, 3, 5, 7, 8, 10],
  triad: ['m', 'dim', '', 'm', 'm', '', ''],
  seventh: ['m7', 'm7b5', 'maj7', 'm7', 'm7', 'maj7', '7'],
  roman: ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII'],
};

export default defineFormula({
  title: 'Key signature',
  summary:
    'Gives the sharps or flats of a key, its relative and parallel keys, and the chords that belong to it.',
  about:
    'Enter a key to find its signature, or enter a number of sharps or flats to find the major and minor keys that use it. Relative keys share a signature, and parallel keys share a tonic. Sharps are always added in the order F C G D A E B and flats in the reverse. Minor-key chords come from the natural minor scale; in practice the fifth chord is often made major, so that row is listed too. Keys beyond seven sharps or flats are theoretical and are normally written as their enharmonic equivalent.',
  tags: [
    'key signature',
    'circle of fifths',
    'how many sharps in this key',
    'relative minor',
    'relative major',
    'diatonic chords',
    'chords in a key',
    'music theory',
    'order of sharps',
  ],
  sources: [
    {
      title: 'Open Music Theory, "Major Scales, Scale Degrees, and Key Signatures"',
      url: 'https://viva.pressbooks.pub/openmusictheory/',
    },
  ],
  inputs: {
    by: f.choice({
      label: 'Start from',
      options: { key: 'A key', count: 'Sharps or flats' },
      default: 'key',
    }),
    musicKey: f.text({
      label: 'Key',
      maxLength: 16,
      default: 'D',
      when: { by: 'key' },
      help: 'Such as D, Bb major, or F#m.',
    }),
    count: f.integer({
      label: 'Sharps or flats',
      min: -7,
      max: 7,
      default: 3,
      when: { by: 'count' },
      help: 'Positive for sharps, negative for flats: −3 is three flats.',
    }),
    mode: f.choice({
      label: 'Chords for',
      options: { major: 'The major key', minor: 'The minor key' },
      default: 'major',
      when: { by: 'count' },
    }),
  },
  outputs: {
    signature: f.text({ label: 'Key signature' }),
    named: f.text({ label: 'Key' }),
    accidentals: f.optional(f.text({ label: 'Accidentals in order' })),
    relative: f.text({ label: 'Relative key' }),
    parallel: f.text({ label: 'Parallel key' }),
    enharmonic: f.optional(f.text({ label: 'Enharmonic equivalent' })),
    neighbors: f.text({ label: 'Neighboring keys' }),
    chords: f.table({
      label: 'Diatonic chords',
      columns: {
        numeral: f.text({ label: 'Numeral' }),
        triad: f.text({ label: 'Triad' }),
        seventh: f.text({ label: 'Seventh' }),
      },
    }),
  },
  headline: { by: { count: 'named' } },
  compute: ({ by, musicKey, count, mode }) => {
    const k: Key =
      by === 'key' ? keyOf(musicKey, 'musicKey') : keyFromSignature(count, mode === 'minor');
    const s = signature(k);
    check(
      Math.abs(s) <= 12,
      `${keyName(k)} would need ${signatureText(s)}. Use a simpler spelling of the same key.`,
      'musicKey',
    );
    const describe = (x: Key) => `${keyName(x)} (${signatureText(signature(x)).toLowerCase()})`;
    const acc: string[] = [];
    for (let i = 0; i < Math.min(7, Math.abs(s)); i++) {
      const extra = i + 7 < Math.abs(s) ? 7 : 0;
      acc.push(name(fromFifths(s > 0 ? 6 + i + extra : -2 - i - extra)));
    }
    const set = k.minor ? MINOR : MAJOR;
    const chords = set.semis.map((semi, i) => {
      const r = above(k.tonic, i, semi);
      return {
        numeral: set.roman[i],
        triad: chordName(r, set.triad[i], null),
        seventh: chordName(r, set.seventh[i], null),
      };
    });
    if (k.minor) {
      const r = above(k.tonic, 4, 7);
      chords.push({
        numeral: 'V (harmonic minor)',
        triad: chordName(r, '', null),
        seventh: chordName(r, '7', null),
      });
    }
    const alt = keyFromSignature(s > 0 ? s - 12 : s + 12, k.minor);
    const par: Key = { tonic: k.tonic, minor: !k.minor };
    const near = [s - 1, s + 1].map((x) => keyName(keyFromSignature(x, k.minor)));
    return {
      signature: signatureText(s),
      named:
        by === 'key'
          ? keyName(k)
          : `${keyName(keyFromSignature(s, false))} or ${keyName(keyFromSignature(s, true))}`,
      accidentals: acc.length ? acc.join(' ') : null,
      relative: keyName(keyFromSignature(s, !k.minor)),
      parallel: describe(par),
      enharmonic:
        Math.abs(signature(alt)) <= 7 && pc(alt.tonic) === pc(k.tonic) ? describe(alt) : null,
      neighbors: near.join(', '),
      chords,
    };
  },
  examples: [
    {
      title: 'D major',
      inputs: { musicKey: 'D' },
      outputs: {
        signature: '2 sharps',
        accidentals: 'F♯ C♯',
        relative: 'B minor',
        parallel: 'D minor (1 flat)',
      },
    },
    {
      title: 'C minor',
      inputs: { musicKey: 'Cm' },
      outputs: {
        signature: '3 flats',
        accidentals: 'B♭ E♭ A♭',
        relative: 'E♭ major',
        chords: [
          { triad: 'Cm' },
          { triad: 'Ddim', seventh: 'Dm7♭5' },
          { triad: 'E♭' },
          { triad: 'Fm' },
          { triad: 'Gm' },
          { triad: 'A♭' },
          { triad: 'B♭', seventh: 'B♭7' },
          { triad: 'G', seventh: 'G7' },
        ],
      },
    },
    {
      title: 'Four sharps',
      inputs: { by: 'count', count: 4 },
      outputs: { named: 'E major or C♯ minor', accidentals: 'F♯ C♯ G♯ D♯' },
    },
    {
      title: 'F sharp major',
      inputs: { musicKey: 'F#' },
      outputs: { signature: '6 sharps', enharmonic: 'G♭ major (6 flats)' },
    },
    {
      title: 'C major',
      inputs: { musicKey: 'C' },
      outputs: { signature: 'No sharps or flats', relative: 'A minor', accidentals: null },
    },
  ],
  refusals: [{ inputs: { musicKey: 'Fbb' }, message: 'simpler spelling' }],
});

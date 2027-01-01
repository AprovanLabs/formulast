import { check, defineFormula, f, lcm } from 'formulast';
import { mod } from '../_shared/theory';

/** Bjorklund's algorithm, as Toussaint applies it to rhythm. */
function bjorklund(k: number, n: number): number[] {
  if (k === 0) return Array(n).fill(0);
  let a: number[][] = Array.from({ length: k }, () => [1]);
  let b: number[][] = Array.from({ length: n - k }, () => [0]);
  while (b.length > 1) {
    const m = Math.min(a.length, b.length);
    const joined = a.slice(0, m).map((g, i) => [...g, ...b[i]]);
    b = a.length > m ? a.slice(m) : b.slice(m);
    a = joined;
  }
  return [...a, ...b].flat();
}

const show = (p: number[]) => p.map((x) => (x ? 'x' : '.')).join('');

/** Traditional rhythms Toussaint (2005) identifies with these patterns. */
const KNOWN: Record<string, string> = {
  '2,5': 'Khafif-e-ramal, a 13th-century Persian rhythm',
  '3,4': 'Cumbia and calypso',
  '3,7': 'Ruchenitza, a Bulgarian folk dance',
  '3,8': 'Cuban tresillo',
  '4,9': 'Aksak, a Turkish rhythm',
  '4,11': 'Used by Frank Zappa in "Outside Now"',
  '5,8': 'Cuban cinquillo',
  '5,12': 'Venda clapping pattern, South Africa',
  '5,16': 'Bossa nova necklace',
  '7,12': 'West African bell pattern',
  '7,16': 'Samba necklace, Brazil',
  '9,16': 'Central African rhythm necklace',
};

export default defineFormula({
  title: 'Euclidean rhythm',
  summary:
    'Spreads pulses as evenly as possible over a number of steps, or lays out a polyrhythm on a shared grid.',
  about:
    'A Euclidean rhythm E(k, n) places k hits in n steps as evenly as it can, using the procedure Godfried Toussaint adapted from Bjorklund’s algorithm. Many traditional rhythms turn up this way, such as the tresillo E(3, 8). Rotation shifts the pattern left by that many steps. Sequencers differ in where they start some patterns, so rotate to taste. In polyrhythm mode, two or three pulse counts share one cycle on the shortest grid that fits them all.',
  tags: [
    'euclidean sequencer',
    'polyrhythm',
    'bjorklund',
    'how to play 3 against 2',
    'rhythm generator',
    'tresillo',
    'drum pattern',
    'step sequencer',
  ],
  sources: [
    {
      title:
        'Godfried Toussaint, The Euclidean Algorithm Generates Traditional Musical Rhythms (Bridges, 2005)',
      url: 'https://cgm.cs.mcgill.ca/~godfried/publications/banff.pdf',
    },
  ],
  inputs: {
    mode: f.choice({
      label: 'Pattern',
      options: { euclid: 'Euclidean rhythm', poly: 'Polyrhythm' },
      default: 'euclid',
    }),
    pulses: f.integer({ label: 'Pulses', min: 0, max: 64, default: 5, when: { mode: 'euclid' } }),
    steps: f.integer({ label: 'Steps', min: 1, max: 64, default: 8, when: { mode: 'euclid' } }),
    rotation: f.integer({
      label: 'Rotation',
      min: -63,
      max: 63,
      default: 0,
      when: { mode: 'euclid' },
      help: 'Steps to shift the pattern left. Negative shifts right.',
    }),
    voices: f.list({
      label: 'Pulses in each voice',
      of: f.integer({ label: 'Pulses', min: 1, max: 16 }),
      min: 2,
      max: 3,
      default: [3, 2],
      when: { mode: 'poly' },
    }),
  },
  outputs: {
    pattern: f.text({ label: 'Pattern' }),
    onsets: f.list({ label: 'Hits on steps', of: f.integer({ label: 'Step' }) }),
    gaps: f.optional(f.text({ label: 'Gaps between hits' })),
    known: f.optional(f.text({ label: 'Known as' })),
    grid: f.integer({ label: 'Grid length', unit: 'steps' }),
    together: f.optional(f.integer({ label: 'Steps where every voice hits' })),
    rows: f.table({
      label: 'Voices',
      columns: {
        voice: f.text({ label: 'Voice' }),
        hits: f.text({ label: 'Pattern' }),
      },
    }),
  },
  compute: ({ mode, pulses, steps, rotation, voices }) => {
    if (mode === 'euclid') {
      check(pulses <= steps, 'There can’t be more pulses than steps.', 'pulses');
      const base = bjorklund(pulses, steps);
      const r = mod(rotation, steps);
      const p = [...base.slice(r), ...base.slice(0, r)];
      const at = p.flatMap((x, i) => (x ? [i] : []));
      const gaps = at.map((x, i) => (i + 1 < at.length ? at[i + 1] - x : at[0] + steps - x));
      return {
        pattern: show(p),
        onsets: at.map((x) => x + 1),
        gaps: gaps.length ? gaps.join('-') : null,
        known: KNOWN[`${pulses},${steps}`] ?? null,
        grid: steps,
        together: null,
        rows: [{ voice: `E(${pulses}, ${steps})`, hits: show(p) }],
      };
    }
    const n = voices.reduce(lcm, 1);
    check(
      n <= 240,
      `That needs a grid of ${n} steps. Choose counts with a common multiple up to 240.`,
      'voices',
    );
    const rows = voices.map((v) =>
      Array.from({ length: n }, (_, i) => (i % (n / v) === 0 ? 1 : 0)),
    );
    const all = rows[0].map((_, i) => rows.reduce((t, r) => t + r[i], 0));
    return {
      pattern: rows.map(show).join('\n'),
      onsets: [],
      gaps: null,
      known: null,
      grid: n,
      together: all.filter((c) => c === rows.length).length,
      rows: rows.map((r, i) => ({ voice: String(voices[i]), hits: show(r) })),
    };
  },
  examples: [
    {
      title: 'Cinquillo E(5, 8)',
      inputs: { pulses: 5, steps: 8 },
      outputs: { pattern: 'x.xx.xx.', gaps: '2-1-2-1-2', known: 'Cuban cinquillo' },
    },
    {
      title: 'Tresillo E(3, 8)',
      inputs: { pulses: 3, steps: 8 },
      outputs: { pattern: 'x..x..x.', onsets: [1, 4, 7] },
    },
    {
      title: 'E(5, 13)',
      inputs: { pulses: 5, steps: 13 },
      outputs: { pattern: 'x..x.x..x.x..' },
    },
    {
      title: 'E(7, 16)',
      inputs: { pulses: 7, steps: 16 },
      outputs: { pattern: 'x..x.x.x..x.x.x.' },
    },
    {
      title: 'Rotated tresillo',
      inputs: { pulses: 3, steps: 8, rotation: 2 },
      outputs: { pattern: '.x..x.x.' },
    },
    {
      title: 'Three against two',
      inputs: { mode: 'poly', voices: [3, 2] },
      outputs: { pattern: 'x.x.x.\nx..x..', grid: 6, together: 1 },
    },
    {
      title: 'Four against three',
      inputs: { mode: 'poly', voices: [4, 3] },
      outputs: { grid: 12, rows: [{ hits: 'x..x..x..x..' }, { hits: 'x...x...x...' }] },
    },
  ],
  refusals: [{ inputs: { pulses: 9, steps: 8 }, message: 'more pulses' }],
});

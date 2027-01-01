import { check, defineFormula, f, refuse, round } from 'formulast';
import { mod, pc, readKey } from '../_shared/theory';

// Indexed by Camelot number − 1.
const MINOR = ['A♭m', 'E♭m', 'B♭m', 'Fm', 'Cm', 'Gm', 'Dm', 'Am', 'Em', 'Bm', 'F♯m', 'D♭m'];
const MAJOR = ['B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F', 'C', 'G', 'D', 'A', 'E'];

interface Slot {
  n: number; // 0..11
  minor: boolean;
}

const slotOf = (p: number, minor: boolean): Slot => ({
  n: mod((minor ? p + 3 : p) * 7 + 7),
  minor,
});
const pitchOf = (s: Slot) => mod((s.n - 7) * 7 + (s.minor ? 9 : 0));
const camelot = (s: Slot) => `${s.n + 1}${s.minor ? 'A' : 'B'}`;
const openKey = (s: Slot) => `${mod(s.n - 7) + 1}${s.minor ? 'm' : 'd'}`;
const keyText = (s: Slot) => (s.minor ? MINOR : MAJOR)[s.n];
const both = (s: Slot) => `${camelot(s)} (${keyText(s)})`;
const step = (s: Slot, by: number, flip = false): Slot => ({
  n: mod(s.n + by),
  minor: flip ? !s.minor : s.minor,
});

function read(text: string, field: string): Slot {
  const t = text.trim();
  let m = /^0?(1[0-2]|[1-9])\s*([ab])$/i.exec(t);
  if (m) return { n: +m[1] - 1, minor: m[2].toLowerCase() === 'a' };
  m = /^0?(1[0-2]|[1-9])\s*([dm])$/i.exec(t);
  if (m) return { n: mod(+m[1] - 1 + 7), minor: m[2].toLowerCase() === 'm' };
  const k = readKey(t);
  if (!k) refuse('Enter a key such as Am, F# minor, 8A, or 1m.', field);
  return slotOf(pc(k.tonic), k.minor);
}

function relation(a: Slot, b: Slot) {
  const d = mod(b.n - a.n);
  if (a.minor === b.minor) {
    if (d === 0) return 'Same key';
    if (d === 1) return 'One step up, lifts energy';
    if (d === 11) return 'One step down, lowers energy';
    if (d === 2) return 'Energy boost (+2)';
    if (d === 7) return 'Semitone boost (+7)';
  } else {
    if (d === 0) return a.minor ? 'Relative major' : 'Relative minor';
    if ((a.minor && d === 11) || (!a.minor && d === 1)) return 'Diagonal mix';
  }
  return null;
}

const signed = (x: number, p = 2) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(round(x, p))}`;

export default defineFormula({
  title: 'Harmonic mixing',
  summary:
    'Lists the keys that mix well with a track and shows how a tempo change shifts its pitch.',
  about:
    'DJs place keys on a wheel of twelve positions, written as Camelot codes (8A is A minor, 8B is C major) or Open Key codes (1m and 1d). The safest mixes stay in the same key, move one step around the wheel, or switch between relative major and minor. Jumps of +2 or +7 and the diagonal move are bolder choices that work on some tracks. Without key lock, speeding a track up raises its pitch: about 5.9% is one semitone, which moves the key seven steps around the wheel. Compatible keys are then listed for the shifted key.',
  tags: [
    'camelot wheel',
    'mixing in key',
    'what key mixes with this',
    'dj',
    'open key',
    'key lock',
    'pitch shift',
    'tempo change',
    'mashup',
  ],
  equation:
    'tempo change = target BPM ÷ original BPM − 1\nsemitones = 12 × log₂(target BPM ÷ original BPM)\nCamelot steps = 7 × semitones (mod 12)',
  sources: [
    {
      title: 'Mixed In Key, Harmonic Mixing Guide',
      url: 'https://mixedinkey.com/harmonic-mixing-guide/',
    },
    {
      title: 'Mixed In Key, Use Advanced Harmonic Mixing Techniques',
      url: 'https://mixedinkey.com/book/use-advanced-harmonic-mixing-techniques/',
    },
  ],
  inputs: {
    trackKey: f.text({ label: 'Key of the track', maxLength: 16, help: 'Such as Am, 8A, or 1m.' }),
    bpm: f.optional(f.number({ label: 'Original tempo', unit: 'BPM', min: 40, max: 250 })),
    target: f.optional(f.number({ label: 'Playing tempo', unit: 'BPM', min: 40, max: 250 })),
    keyLock: f.boolean({
      label: 'Key lock on',
      default: false,
      help: 'Key lock (master tempo) keeps the pitch fixed when the tempo changes.',
    }),
    next: f.optional(
      f.text({
        label: 'Key of the next track',
        maxLength: 16,
        help: 'Optional. Checks one transition.',
      }),
    ),
  },
  outputs: {
    code: f.text({ label: 'Key as played' }),
    open: f.text({ label: 'Open Key code' }),
    match: f.optional(f.text({ label: 'Transition to the next track' })),
    tempoChange: f.optional(f.percent({ label: 'Tempo change' })),
    pitchShift: f.optional(f.number({ label: 'Pitch shift', unit: 'semitones', decimals: 2 })),
    drift: f.optional(f.text({ label: 'Tuning' })),
    matches: f.table({
      label: 'Compatible keys',
      columns: {
        camelot: f.text({ label: 'Camelot' }),
        musical: f.text({ label: 'Key' }),
        openKey: f.text({ label: 'Open Key' }),
        effect: f.text({ label: 'Effect' }),
      },
    }),
  },
  compute: ({ trackKey, bpm, target, keyLock, next }) => {
    const start = read(trackKey, 'trackKey');
    check(
      (bpm === null) === (target === null),
      'Give both tempos, or neither.',
      bpm === null ? 'bpm' : 'target',
    );
    let now = start;
    let tempoChange: number | null = null;
    let pitchShift: number | null = null;
    let drift: string | null = null;
    if (bpm !== null && target !== null) {
      const r = target / bpm;
      tempoChange = (r - 1) * 100;
      pitchShift = keyLock ? 0 : 12 * Math.log2(r);
      const whole = Math.round(pitchShift);
      now = slotOf(mod(pitchOf(start) + whole), start.minor);
      const cents = Math.round((pitchShift - whole) * 100);
      drift = keyLock
        ? 'Pitch held by key lock'
        : cents === 0
          ? `In tune, ${signed(whole, 0)} semitones from ${both(start)}`
          : `${Math.abs(cents)} cents ${cents > 0 ? 'sharp' : 'flat'} of ${both(now)}`;
    }
    let match: string | null = null;
    if (next?.trim()) {
      const b = read(next, 'next');
      const rel = relation(now, b);
      if (rel) match = `${both(now)} → ${both(b)}: ${rel}`;
      else {
        let fix = 0;
        for (const s of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
          const moved = slotOf(mod(pitchOf(b) + s), b.minor);
          const d = mod(moved.n - now.n);
          if (d === 0 || (moved.minor === now.minor && (d === 1 || d === 11))) {
            fix = s;
            break;
          }
        }
        match = `${both(now)} → ${both(b)}: likely clash. Shift the next track ${signed(fix, 0)} semitone${Math.abs(fix) === 1 ? '' : 's'}.`;
      }
    }
    const list = [
      now,
      step(now, 1),
      step(now, -1),
      step(now, 0, true),
      step(now, now.minor ? -1 : 1, true),
      step(now, 2),
      step(now, 7),
    ];
    return {
      code: both(now),
      open: openKey(now),
      match,
      tempoChange,
      pitchShift,
      drift,
      matches: list.map((s) => ({
        camelot: camelot(s),
        musical: keyText(s),
        openKey: openKey(s),
        effect: relation(now, s)!,
      })),
    };
  },
  examples: [
    {
      title: 'A minor',
      inputs: { trackKey: 'Am' },
      outputs: {
        code: '8A (Am)',
        open: '1m',
        matches: [
          { camelot: '8A' },
          { camelot: '9A', musical: 'Em' },
          { camelot: '7A', musical: 'Dm' },
          { camelot: '8B', musical: 'C' },
          { camelot: '7B', musical: 'F' },
          { camelot: '10A', musical: 'Bm' },
          { camelot: '3A', musical: 'B♭m' },
        ],
      },
    },
    {
      title: 'Sped up one semitone',
      inputs: { trackKey: '8A', bpm: 120, target: 127.135 },
      outputs: { code: '3A (B♭m)', pitchShift: 1, tempoChange: 5.946 },
      tolerance: 0.001,
    },
    {
      title: 'With key lock',
      inputs: { trackKey: 'F# minor', bpm: 124, target: 128, keyLock: true, next: '12A' },
      outputs: {
        code: '11A (F♯m)',
        pitchShift: 0,
        tempoChange: 3.2258,
        match: '11A (F♯m) → 12A (D♭m): One step up, lifts energy',
      },
      tolerance: 0.0001,
    },
    {
      title: 'A clash',
      inputs: { trackKey: '1d', next: 'F#' },
      outputs: {
        code: '8B (C)',
        match: '8B (C) → 2B (F♯): likely clash. Shift the next track +1 semitone.',
      },
    },
  ],
  refusals: [{ inputs: { trackKey: '13A' }, message: 'Enter a key' }],
});

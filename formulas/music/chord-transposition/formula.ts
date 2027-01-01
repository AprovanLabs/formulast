import { check, defineFormula, f, plural } from 'formulast';
import { type Chord, chordName, readChord } from '../_shared/chords';
import {
  above,
  FLAT,
  fifthsOf,
  inKey,
  type Key,
  keyName,
  keyOf,
  mod,
  type Note,
  pc,
  plain,
  SHARP,
  signature,
  styleInput,
  usualKey,
} from '../_shared/theory';

/** How far written pitch sits above concert pitch, in letters and semitones. */
const INSTRUMENTS = {
  bb: ['B♭ (trumpet, clarinet, tenor sax)', 1, 2],
  a: ['A (clarinet in A)', 2, 3],
  eb: ['E♭ (alto and baritone sax)', 5, 9],
  f: ['F (French horn, English horn)', 4, 7],
  g: ['G (alto flute)', 3, 5],
  d: ['D (trumpet in D)', -1, -2],
} as const;

const isMinor = (c: Chord) => c.degrees.some((d) => d.num === 3 && d.alter === -1);
const FILLER = /^[|([]*(?:[|:,;/\\%.\-–—~()[\]x×*]+|[x×]\d+|\d+[x×]|N\.?C\.?|\d+\/\d+)[|)\],;]*$/i;

type Placed = { pre: string; c: Chord; post: string; len: number };
type Piece = string | Placed;

/** Splits wrapping punctuation off a token. */
function token(t: string): Placed | null {
  const m = /^([|([]*)(.*?)([|)\],;.*]*)$/.exec(t)!;
  let [, pre, body, post] = m;
  // Give back closing brackets that belong to the chord, as in G7(b9).
  while (post.startsWith(')') && body.split('(').length > body.split(')').length) {
    body += ')';
    post = post.slice(1);
  }
  const c = body && readChord(body);
  return c ? { pre, c, post, len: body.length } : null;
}

const filler = (t: string) => !t.trim() || FILLER.test(t);

/** One chord, or several joined without spaces as in |C|G|, C,G, or C-G. */
function pieces(t: string): Piece[] | null {
  if (filler(t)) return [t];
  const one = token(t);
  if (one) return [one];
  const out: Piece[] = [];
  for (const p of t.split(/([|:]{1,3}|[,;–—-]+(?=[([]?[A-G]))/)) {
    if (!p) continue;
    if (filler(p)) out.push(p);
    else {
      const c = token(p);
      if (!c) return null;
      out.push(c);
    }
  }
  return out;
}

/** Whether an unreadable token was probably meant as a chord. */
function chordLike(t: string) {
  const s = plain(t).replace(/^[|([]+/, '');
  const m = /^[A-G](##|bb|#|b)?(.*)$/.exec(s);
  if (!m) return false;
  const rest = m[2];
  if (
    /^(maj|Maj|min|Min|dim|aug|sus|add|alt|m|M|\+|-|°|º|ø|Δ|∆)?(?:[\d#+°øΔ]|\([b#\d+]|\((?:add|sus|no))/.test(
      rest,
    )
  )
    return true;
  if (/^(maj|Maj|dim|aug|sus|add)/.test(rest) || /\/[A-G]/.test(rest)) return true;
  return !!m[1] && (m[1].includes('#') || /^(m|M|min)?$/.test(rest));
}

const clip = (t: string) => (t.length > 20 ? `${t.slice(0, 20)}…` : t);

function parse(chart: string) {
  const skipped: string[] = [];
  const lines = chart.split('\n').map((line, n): Piece[] => {
    if (/\[[^\]]+\]/.test(line)) {
      const out: Piece[] = [];
      const missed: string[] = [];
      for (const p of line.split(/(\[[^\]]+\])/)) {
        const inner = /^\[(.*)\]$/.exec(p)?.[1];
        if (inner === undefined) {
          if (p) out.push(p);
          continue;
        }
        const parts = inner.split(/(\s+)/).map(pieces);
        if (parts.every((x) => x) && parts.some((x) => x!.some((y) => typeof y !== 'string'))) {
          out.push('[', ...parts.flatMap((x) => x!), ']');
          continue;
        }
        if (inner.split(/\s+/).some(chordLike)) missed.push(clip(p));
        out.push(p);
      }
      if (out.some((p) => typeof p !== 'string')) {
        skipped.push(...missed);
        return out;
      }
      if (missed.length) {
        skipped.push(...missed);
        return [line];
      }
    }
    const out: Piece[] = [];
    const unknown: string[] = [];
    let chords = 0;
    for (const p of line.split(/(\s+)/)) {
      const got = pieces(p);
      if (!got) {
        unknown.push(p);
        continue;
      }
      chords += got.filter((x) => typeof x !== 'string').length;
      out.push(...got);
    }
    if (!unknown.length) return chords ? out : [line];
    const odd = unknown.filter(chordLike);
    const total = chords + unknown.length;
    const meant =
      odd.length > 0
        ? (chords + odd.length) * 2 >= total
        : chords >= 2 && chords > unknown.length && chords * 3 >= total * 2;
    if (meant)
      skipped.push(
        `line ${n + 1} (${(odd.length ? odd : unknown).slice(0, 2).map(clip).join(', ')})`,
      );
    return [line];
  });
  return { lines, skipped };
}

export default defineFormula({
  title: 'Chord transposition',
  summary:
    'Moves the chords of a song to another key, by a number of semitones, or for a transposing instrument.',
  about:
    'Paste a list of chords, a chart with chord lines above the lyrics, or lyrics with chords in [brackets]. Only lines made up entirely of chords are changed, so lyrics stay as written. A warning names any chord, or line that looks like chords, that couldn’t be read and was left as it was. Chords keep their place in the scale, which gives the spelling that fits the new key. Without a starting key, the first chord is taken as the key. For a transposing instrument, "Concert to written" turns sounding chords into what the player reads: a B♭ trumpet reads D for a concert C. Octave differences, as on tenor sax, don’t change chord names.',
  tags: [
    'transpose chords',
    'transposer',
    'change key',
    'how do i transpose this song',
    'transposing instruments',
    'chord chart',
    'chordpro',
    'concert pitch',
    'music theory',
  ],
  inputs: {
    chart: f.text({
      label: 'Chords or chart',
      multiline: true,
      maxLength: 6000,
      help: 'Chords separated by spaces, chord lines over lyrics, or [C]inline [G]chords.',
    }),
    by: f.choice({
      label: 'Transpose by',
      options: { key: 'Key', semitones: 'Semitones', instrument: 'Instrument' },
      default: 'key',
    }),
    from: f.optional(
      f.text({
        label: 'Current key',
        maxLength: 16,
        help: 'Such as G or Em. Leave blank to use the first chord.',
      }),
    ),
    to: f.text({ label: 'New key', maxLength: 16, default: 'C', when: { by: 'key' } }),
    semitones: f.integer({
      label: 'Semitones',
      min: -24,
      max: 24,
      default: 2,
      when: { by: 'semitones' },
      help: 'Positive moves up, negative moves down.',
    }),
    instrument: f.choice({
      label: 'Instrument',
      options: {
        bb: INSTRUMENTS.bb[0],
        a: INSTRUMENTS.a[0],
        eb: INSTRUMENTS.eb[0],
        f: INSTRUMENTS.f[0],
        g: INSTRUMENTS.g[0],
        d: INSTRUMENTS.d[0],
      },
      default: 'bb',
      when: { by: 'instrument' },
    }),
    direction: f.choice({
      label: 'Direction',
      options: { written: 'Concert to written', concert: 'Written to concert' },
      default: 'written',
      when: { by: 'instrument' },
    }),
    spelling: f.choice({
      label: 'Spelling',
      options: { auto: 'Fit the key', sharps: 'Sharps', flats: 'Flats' },
      default: 'auto',
      advanced: true,
    }),
    style: styleInput,
  },
  outputs: {
    result: f.text({ label: 'Transposed chords' }),
    skipped: f.optional(f.text({ label: 'Not transposed' })),
    shift: f.text({ label: 'Shift' }),
    keys: f.text({ label: 'Key change' }),
    count: f.integer({ label: 'Chords moved' }),
  },
  compute: (i) => {
    const { lines, skipped } = parse(i.chart.replace(/\r/g, ''));
    const all = lines.flat().filter((p): p is Placed => typeof p !== 'string');
    check(
      all.length,
      skipped.length
        ? `Couldn't read ${skipped[0]}. Check the chord spelling.`
        : 'No chords found. Put chords on their own line or in [brackets].',
      'chart',
    );
    const first = all[0].c;
    const given = i.from?.trim() ? keyOf(i.from, 'from') : null;
    const start: Key = given ?? { tonic: first.root, minor: isMinor(first) };

    let target: Key;
    let semis: number;
    const settle = (letters: number, s: number): Key => {
      const k = { tonic: above(start.tonic, letters, s), minor: start.minor };
      return Math.abs(signature(k)) > 7 ? usualKey(pc(k.tonic), k.minor) : k;
    };
    if (i.by === 'key') {
      const k = keyOf(i.to, 'to');
      const said = /m/i.test(i.to);
      target = { tonic: k.tonic, minor: said ? k.minor : start.minor };
      semis = mod(pc(target.tonic) - pc(start.tonic));
      if (semis > 6) semis -= 12;
    } else if (i.by === 'semitones') {
      semis = i.semitones;
      target = mod(semis) === 0 ? start : usualKey(mod(pc(start.tonic) + semis), start.minor);
    } else {
      const [, l, s] = INSTRUMENTS[i.instrument];
      const sign = i.direction === 'written' ? 1 : -1;
      semis = sign * s;
      target = settle(sign * l, semis);
    }
    const letters = mod(target.tonic.letter - start.tonic.letter, 7);
    const sig = signature(target);
    const move = (n: Note): Note => {
      const p = mod(pc(n) + semis);
      if (i.spelling === 'sharps') return SHARP[p];
      if (i.spelling === 'flats') return FLAT[p];
      const r = above(n, letters, semis);
      const k = fifthsOf(r);
      // Keep the diatonic spelling unless it strays far from the new key.
      return Math.abs(r.acc) > 1 || k < sig - 7 || k > sig + 10 ? inKey(p, sig) : r;
    };
    const write = (c: Chord) =>
      chordName(move(c.root), c.suffix, c.bass ? move(c.bass) : null, i.style);

    const lyrics = lines.some(
      (l) => l.length === 1 && typeof l[0] === 'string' && /[a-z]{2}/i.test(l[0]),
    );
    const result = lines
      .map((line) => {
        const inline = line.includes('[');
        let out = '';
        let drift = 0;
        for (const p of line) {
          if (typeof p === 'string') {
            // Keep chords over the same syllables when their names change length.
            if (lyrics && !inline && drift && /^ +$/.test(p)) {
              const len = Math.max(1, p.length - drift);
              drift -= p.length - len;
              out += ' '.repeat(len);
            } else out += p;
          } else {
            const t = p.pre + write(p.c) + p.post;
            drift += t.length - (p.pre.length + p.post.length + p.len);
            out += t;
          }
        }
        return out;
      })
      .join('\n');
    const shown = (k: Key) =>
      i.spelling === 'auto'
        ? keyName(k, i.style)
        : keyName({ ...k, tonic: (i.spelling === 'sharps' ? SHARP : FLAT)[pc(k.tonic)] }, i.style);
    return {
      result,
      skipped: skipped.length
        ? `Left unchanged because a chord couldn’t be read: ${skipped.slice(0, 5).join('; ')}${skipped.length > 5 ? `; and ${skipped.length - 5} more` : ''}`
        : null,
      shift:
        semis === 0
          ? 'No change'
          : `${semis > 0 ? 'Up' : 'Down'} ${plural(Math.abs(semis), 'semitone')}`,
      keys: `${keyName(start, i.style)}${given ? '' : ' (from the first chord)'} → ${shown(target)}`,
      count: all.length,
    };
  },
  examples: [
    {
      title: 'G to B flat',
      inputs: { chart: 'G D/F# Em C', from: 'G', to: 'Bb' },
      outputs: { result: 'B♭ F/A Gm E♭', shift: 'Up 3 semitones' },
    },
    {
      title: 'Up a whole step',
      inputs: { chart: 'C Am F G7', by: 'semitones', semitones: 2 },
      outputs: { result: 'D Bm G A7' },
    },
    {
      title: 'For alto sax',
      inputs: { chart: 'F Bb C7 Dm', by: 'instrument', instrument: 'eb' },
      outputs: { result: 'D G A7 Bm', keys: 'F major (from the first chord) → D major' },
    },
    {
      title: 'Trumpet part back to concert',
      inputs: { chart: 'D G A7', by: 'instrument', direction: 'concert' },
      outputs: { result: 'C F G7', shift: 'Down 2 semitones' },
    },
    {
      title: 'Chords over lyrics',
      inputs: { chart: 'Bb      F       Gm\nWalking down the road', from: 'Bb', to: 'C' },
      outputs: { result: 'C       G       Am\nWalking down the road' },
    },
    {
      title: 'Inline chords',
      inputs: { chart: '[Am]Hold the [F]line and [G]go', from: 'Am', to: 'F#m', style: 'ascii' },
      outputs: { result: '[F#m]Hold the [D]line and [E]go' },
    },
    {
      title: 'Grouped chords and bar lines',
      inputs: { chart: 'C G\nAm F (C G)\n|C|G| (N.C.)', by: 'semitones', semitones: 2 },
      outputs: { result: 'D A\nBm G (D A)\n|D|A| (N.C.)', count: 8, skipped: null },
    },
    {
      title: 'A chord that can’t be read',
      inputs: { chart: '[C]Hello [G7x]world', by: 'semitones', semitones: 2 },
      outputs: {
        result: '[D]Hello [G7x]world',
        skipped: 'Left unchanged because a chord couldn’t be read: [G7x]',
      },
    },
  ],
  refusals: [{ inputs: { chart: 'just some lyrics' }, message: 'No chords' }],
});

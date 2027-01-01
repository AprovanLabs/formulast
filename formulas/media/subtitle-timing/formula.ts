import { check, defineFormula, f, plural, round } from 'formulast';
import {
  type Cue,
  length,
  MAX_MS,
  parse,
  readStamp,
  retimeInline,
  stamp,
  visible,
  write,
} from './subs';

const MAX_OUT = 50000;
const MAX_FLAGS = 200;

const sample = `1
00:00:01,200 --> 00:00:03,800
The ferry leaves at six.

2
00:00:04,100 --> 00:00:07,400
<i>Then we have an hour
to find the tickets.</i>

3
00:00:07,600 --> 00:00:08,900
I checked every pocket of every coat in the hallway.

4
00:00:09,500 --> 00:00:12,000
Did you look in the kitchen drawer?

5
00:00:12,400 --> 00:00:13,000
Found them!

6
00:00:14,000 --> 00:00:17,500
Good. Grab your bag and meet me outside.`;

const vttSample = `WEBVTT

NOTE Recorded for the spring workshop

intro
00:02.000 --> 00:05.500 align:start
<v Maya>Welcome to the repair café.

00:06.000 --> 00:09.250
<v Omar>Bring lamps, toasters &amp; radios.

00:10.000 --> 00:11.200
<v Maya>We open the doors at ten and stay until four.`;

const anchor = (label: string, help: string) =>
  f.text({ label, help, maxLength: 20, default: '', when: { mode: 'resync' } });

/** An anchor as milliseconds: a timestamp or plain seconds. */
function readAnchor(t: string, field: string, fallback: number): number {
  const s = t.trim();
  if (!s) return fallback;
  const ms = /^\d{1,6}(\.\d+)?$/.test(s) ? Math.round(Number(s) * 1000) : readStamp(s);
  check(ms !== null && ms <= MAX_MS, 'Write the time as 01:02:03.500, 02:03.5, or seconds.', field);
  return ms;
}

/** round(num / den), halves away from zero. */
function divRound(num: number, den: number): number {
  const a = Math.abs(num);
  if (a > 2 ** 52) {
    const [n, d] = [BigInt(a), BigInt(den)];
    const q = Number((2n * n + d) / (2n * d));
    return num < 0 ? -q : q;
  }
  let q = Math.floor(a / den);
  let r = a - q * den;
  if (r < 0) [q, r] = [q - 1, r + den];
  else if (r >= den) [q, r] = [q + 1, r - den];
  if (2 * r >= den) q++;
  return num < 0 ? -q : q;
}

const clip = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export default defineFormula({
  title: 'Subtitle timing',
  summary:
    'Shifts or resyncs SRT and WebVTT subtitles, converts between the formats, and flags lines too fast to read.',
  about:
    'Shift every subtitle by a fixed amount, or fix drift by saying when two lines should really appear; every other time then moves along the straight line through those two points. Subtitles pushed wholly before zero are dropped. Reading speed counts visible characters, spaces included and tags and line breaks left out. The default limit of 20 characters a second and the minimum of 5/6 second follow common streaming guidelines for adult viewers; try 17 for children. Converting keeps bold, italic, and underline and drops other styling, positions, and comments. Takes files up to 45,000 characters.',
  tags: [
    'srt shift',
    'subtitle sync',
    'srt to vtt',
    'vtt to srt',
    'webvtt',
    'delay subtitles',
    'subtitle reading speed',
    'characters per second',
    'how to fix subtitle delay',
  ],
  equation: 't′ = b₁ + (t − a₁) × (b₂ − b₁) ÷ (a₂ − a₁)\nspeed = characters ÷ seconds on screen',
  sources: [
    {
      title: 'W3C WebVTT: The Web Video Text Tracks Format',
      url: 'https://www.w3.org/TR/webvtt1/',
    },
    {
      title: 'Netflix English (USA) Timed Text Style Guide',
      url: 'https://partnerhelp.netflixstudios.com/hc/en-us/articles/217350977',
    },
  ],
  inputs: {
    subtitles: f.bulk({
      label: 'Subtitles',
      syntax: 'srt',
      maxLength: 45000,
      help: 'SRT or WebVTT. The format is detected.',
    }),
    mode: f.choice({
      label: 'Timing',
      options: { shift: 'Shift all', resync: 'Resync with two points', keep: 'Keep timing' },
      default: 'shift',
    }),
    offset: f.duration({
      label: 'Shift by',
      unit: 's',
      min: -36000,
      max: 36000,
      default: 0,
      when: { mode: 'shift' },
      help: 'Positive shows subtitles later, negative earlier. Bare numbers are seconds.',
    }),
    firstFrom: anchor('Early line now at', 'Blank uses the start of the first subtitle.'),
    firstTo: anchor('Early line should be at', 'Such as 00:01:02.500. Blank keeps its time.'),
    secondFrom: anchor('Late line now at', 'Blank uses the start of the last subtitle.'),
    secondTo: anchor('Late line should be at', 'Such as 00:48:10.000. Blank keeps its time.'),
    output: f.choice({
      label: 'Save as',
      options: { same: 'Same format', srt: 'SRT', vtt: 'WebVTT' },
      default: 'same',
    }),
    maxSpeed: f.number({
      label: 'Fastest reading speed',
      unit: 'chars/s',
      min: 1,
      max: 100,
      default: 20,
    }),
    minDuration: f.duration({
      label: 'Shortest time on screen',
      unit: 's',
      min: 0,
      max: 10,
      default: 0.833,
      advanced: true,
    }),
    maxLine: f.integer({
      label: 'Longest line',
      unit: 'chars',
      min: 10,
      max: 200,
      default: 42,
      advanced: true,
    }),
  },
  outputs: {
    cueCount: f.integer({ label: 'Subtitles' }),
    tooFast: f.integer({ label: 'Too fast to read' }),
    averageSpeed: f.number({ label: 'Average speed', unit: 'chars/s', decimals: 1 }),
    peakSpeed: f.number({ label: 'Peak speed', unit: 'chars/s', decimals: 1 }),
    stretch: f.optional(f.number({ label: 'Time stretch', unit: '×', decimals: 5 })),
    dropped: f.optional(f.integer({ label: 'Dropped' })),
    endsAt: f.text({ label: 'Last subtitle ends' }),
    notes: f.optional(f.text({ label: 'Notes' })),
    srt: f.code({ label: 'SRT subtitles', syntax: 'srt', maxLength: MAX_OUT }),
    vtt: f.code({ label: 'WebVTT subtitles', syntax: 'vtt', maxLength: MAX_OUT }),
    flagged: f.table({
      label: 'Flagged subtitles',
      max: MAX_FLAGS,
      columns: {
        cue: f.integer({ label: 'No.' }),
        start: f.text({ label: 'Start' }),
        issue: f.text({ label: 'Issue' }),
        speed: f.number({ label: 'Speed', unit: 'chars/s', decimals: 1 }),
        text: f.text({ label: 'Text' }),
      },
    }),
    cues: f.hidden(
      f.table({
        label: 'All subtitles',
        max: 1000,
        columns: {
          cue: f.integer({ label: 'No.' }),
          start: f.number({ label: 'Start', unit: 's' }),
          end: f.number({ label: 'End', unit: 's' }),
          chars: f.integer({ label: 'Characters' }),
          speed: f.number({ label: 'Speed', unit: 'chars/s' }),
        },
      }),
    ),
  },
  compute: (i) => {
    const doc = parse(i.subtitles);
    const to = i.output === 'same' ? doc.format : i.output;
    let map = (ms: number) => ms;
    let stretch: number | null = null;
    const notes: string[] = [];
    if (i.mode === 'shift') {
      const d = round(i.offset * 1000);
      map = (ms) => ms + d;
    } else if (i.mode === 'resync') {
      let [lo, hi] = [Infinity, -Infinity];
      for (const c of doc.cues) [lo, hi] = [Math.min(lo, c.start), Math.max(hi, c.start)];
      const a1 = readAnchor(i.firstFrom, 'firstFrom', lo);
      const b1 = readAnchor(i.firstTo, 'firstTo', a1);
      const a2 = readAnchor(i.secondFrom, 'secondFrom', hi);
      const b2 = readAnchor(i.secondTo, 'secondTo', a2);
      if (!i.firstTo.trim() && !i.secondTo.trim())
        notes.push('Enter when the early and late lines should appear to resync.');
      check(a2 > a1, 'The late line must come after the early line.', 'secondFrom');
      check(b2 > b1, 'The late line must be shown after the early line.', 'secondTo');
      const [num, den] = [b2 - b1, a2 - a1];
      stretch = num / den;
      check(
        stretch >= 0.5 && stretch <= 2,
        `That would stretch time by ${round(stretch, 2)}×. Check the four times.`,
        'secondTo',
      );
      const base = b1 * den;
      map = (ms) => divRound(base + (ms - a1) * num, den);
    }

    let sorted = doc.cues;
    if (sorted.some((c, k) => k > 0 && c.start < sorted[k - 1].start)) {
      sorted = sorted.slice().sort((a, b) => a.start - b.start);
      notes.push('Subtitles were put in time order.');
    }
    const kept: Cue[] = [];
    let carry: string[] = [];
    let [early, empty] = [0, 0];
    for (const c of sorted) {
      const [s, e] = [map(c.start), map(c.end)];
      check(
        e <= MAX_MS,
        'A subtitle would land past 99 hours.',
        i.mode === 'shift' ? 'offset' : 'secondTo',
      );
      if (e <= 0 && c.end > c.start) early++;
      else if (e <= s) empty++;
      else {
        const n: Cue = { ...c, start: Math.max(0, s), end: e, before: carry.concat(c.before) };
        carry = [];
        if (doc.format === 'vtt' && to === 'vtt' && i.mode !== 'keep')
          n.text = retimeInline(c.text, map, n);
        kept.push(n);
        continue;
      }
      carry = carry.concat(c.before);
    }
    doc.after = carry.concat(doc.after);
    check(
      kept.length,
      'No subtitles are left after that change.',
      i.mode === 'shift' ? 'offset' : 'subtitles',
    );
    if (early) notes.push(`Dropped ${plural(early, 'subtitle')} moved before the start.`);
    if (empty) notes.push(`Dropped ${plural(empty, 'subtitle')} with no time on screen.`);
    if (to !== doc.format) {
      const lost =
        doc.format === 'vtt' &&
        (doc.after.length > 0 || doc.cues.some((c) => c.extra || c.before.length));
      if (lost || (doc.format === 'srt' && doc.cues.some((c) => c.extra)))
        notes.push('Comments, styles, and positions do not carry over between formats.');
    }

    const text = write(doc, kept, to);
    check(text.length <= MAX_OUT, 'The result is too long. Split the file in two.', 'subtitles');

    const flagged: { cue: number; start: string; speed: number; issue: string; text: string }[] =
      [];
    const cues: { cue: number; start: number; end: number; chars: number; speed: number }[] = [];
    let [fast, chars, shown, peak, last, issues] = [0, 0, 0, 0, 0, 0];
    const minMs = Math.round(i.minDuration * 1000);
    kept.forEach((c, k) => {
      const lines = visible(c.text, doc.format);
      let [n, wide] = [0, 0];
      for (const l of lines) {
        const w = length(l);
        n += w;
        if (w > wide) wide = w;
      }
      const ms = c.end - c.start;
      const speed = (n * 1000) / ms;
      chars += n;
      shown += ms;
      if (speed > peak) peak = speed;
      const why: string[] = [];
      if (speed > i.maxSpeed + 1e-9) {
        fast++;
        why.push(`Too fast, needs ${round(n / i.maxSpeed, 1)} s`);
      }
      if (ms < minMs) why.push('Too brief');
      if (wide > i.maxLine) why.push(`Line of ${wide} chars`);
      if (c.start < last) why.push('Overlaps');
      if (c.end > last) last = c.end;
      if (why.length && ++issues <= MAX_FLAGS)
        flagged.push({
          cue: k + 1,
          start: stamp(c.start),
          speed,
          issue: why.join('; '),
          text: clip(lines.join(' '), 40),
        });
      if (k < 1000)
        cues.push({
          cue: k + 1,
          start: c.start / 1000,
          end: c.end / 1000,
          chars: n,
          speed: round(speed, 2),
        });
    });
    if (issues > MAX_FLAGS)
      notes.push(`Showing the first ${MAX_FLAGS} of ${issues} flagged subtitles.`);
    return {
      cueCount: kept.length,
      tooFast: fast,
      averageSpeed: (chars * 1000) / shown,
      peakSpeed: peak,
      stretch,
      dropped: early + empty || null,
      endsAt: stamp(last),
      notes: notes.join(' ') || null,
      srt: to === 'srt' ? text : '',
      vtt: to === 'vtt' ? text : '',
      flagged,
      cues,
    };
  },
  checks: {
    'Output reads back with the same timing': (o) => {
      const back = parse(o.srt || o.vtt).cues;
      return (
        back.length === o.cueCount &&
        o.cues.every(
          (c, k) =>
            back[k].start === Math.round(c.start * 1000) &&
            back[k].end === Math.round(c.end * 1000),
        )
      );
    },
    'Subtitles are ordered and positive': (o) =>
      o.cues.every(
        (c, k) => c.start >= 0 && c.end > c.start && (!k || c.start >= o.cues[k - 1].start),
      ),
    'Fast count matches': (o, i) =>
      o.tooFast <= o.cueCount && o.tooFast > 0 === o.peakSpeed > i.maxSpeed + 1e-9,
  },
  probes: [
    {
      subtitles: `WEBVTT\n\n${Array.from(
        { length: 400 },
        (_, k) =>
          `${stamp(k * 2000)} --> ${stamp(k * 2000 + 900)}\n \n&ldquo;Caf&eacute;&rdquo; &mdash; &frac12; &euro;5 &#8217;s &hellip;`,
      ).join('\n\n')}`,
      output: 'srt',
    },
    {
      subtitles: Array.from(
        { length: 560 },
        (_, k) =>
          `${k + 1}\n${stamp(k * 3000, ',')} --> ${stamp(k * 3000 + 1500, ',')}\n<i>Where did you put the keys?</i>`,
      ).join('\n\n'),
      mode: 'resync',
      firstTo: '00:00:01.000',
      secondTo: '00:33:00.000',
      output: 'vtt',
    },
    {
      subtitles: `WEBVTT\n\n${Array.from(
        { length: 600 },
        (_, k) =>
          `${stamp(k * 2000)} --> ${stamp(k * 2000 + 900)}\n<v A>Tom &amp; Jerry <00:59:00.000>ran`,
      ).join('\n\n')}`,
      offset: -3,
    },
    {
      subtitles: Array.from(
        { length: 1200 },
        (_, k) => `${stamp(k * 1000)} --> ${stamp(k * 1000 + 500)}\nHi`,
      ).join('\n\n'),
    },
  ],
  examples: [
    {
      title: 'Delay subtitles by 1.5 seconds',
      inputs: { subtitles: sample, offset: 1.5 },
      outputs: { cueCount: 6, tooFast: 1, endsAt: '00:00:19.000' },
    },
    {
      title: 'Fix drift with two points',
      inputs: {
        subtitles: sample,
        mode: 'resync',
        firstFrom: '00:00:01.200',
        firstTo: '00:00:02.000',
        secondFrom: '00:00:14.000',
        secondTo: '00:00:15.440',
      },
      outputs: { stretch: 1.05, endsAt: '00:00:19.115' },
    },
    {
      title: 'Convert WebVTT to SRT',
      inputs: { subtitles: vttSample, mode: 'keep', output: 'srt' },
      outputs: {
        tooFast: 1,
        srt: '1\n00:00:02,000 --> 00:00:05,500\nWelcome to the repair café.\n\n2\n00:00:06,000 --> 00:00:09,250\nBring lamps, toasters & radios.\n\n3\n00:00:10,000 --> 00:00:11,200\nWe open the doors at ten and stay until four.\n',
      },
    },
    {
      title: 'Convert SRT to WebVTT',
      inputs: {
        subtitles: '1\n00:01:00,000 --> 00:01:02,000\n<i>Salt & pepper</i>',
        offset: -0.25,
        output: 'vtt',
      },
      outputs: {
        vtt: 'WEBVTT\n\n00:00:59.750 --> 00:01:01.750\n<i>Salt &amp; pepper</i>\n',
        averageSpeed: 6.5,
        tooFast: 0,
      },
    },
  ],
  refusals: [
    { inputs: { subtitles: 'hello there' }, message: 'expected a timing line' },
    { inputs: { subtitles: sample, offset: -60 }, message: 'No subtitles are left' },
  ],
});

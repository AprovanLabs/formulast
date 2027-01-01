import { check, defineFormula, f, refuse, round } from 'formulast';

const BEATS = {
  quarter: ['Quarter note', 1],
  eighth: ['Eighth note', 0.5],
  dottedQuarter: ['Dotted quarter note', 1.5],
  half: ['Half note', 2],
  dottedHalf: ['Dotted half note', 3],
  sixteenth: ['Sixteenth note', 0.25],
} as const;

function readTime(t: string): number {
  const s = t.trim().toLowerCase();
  let v = Number.NaN;
  const ms = /^(\d+):([0-5]?\d(?:\.\d+)?)$/.exec(s);
  const hms = /^(\d+):([0-5]?\d):([0-5]?\d(?:\.\d+)?)$/.exec(s);
  const sec = /^(\d*\.?\d+)\s*(s|sec|secs|seconds?)?$/.exec(s);
  const words =
    /^(\d*\.?\d+)\s*m(?:in|ins|inutes?)?\s*(?:(\d*\.?\d+)\s*s(?:ec|ecs|econds?)?)?$/.exec(s);
  if (ms) v = +ms[1] * 60 + +ms[2];
  else if (hms) v = +hms[1] * 3600 + +hms[2] * 60 + +hms[3];
  else if (sec) v = +sec[1];
  else if (words) v = +words[1] * 60 + +(words[2] ?? 0);
  else refuse('Enter a length such as 3:20, 200, or 3m 20s.', 'length');
  check(v > 0 && v <= 360000, 'Enter a length between a moment and 100 hours.', 'length');
  return v;
}

function clock(sec: number) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor(ms / 60000) % 60;
  const s = (ms % 60000) / 1000;
  const ss = (s < 10 ? '0' : '') + String(round(s, 3));
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export default defineFormula({
  title: 'Bars to time',
  summary:
    'Works out the length, number of bars, or tempo of a passage of music from the other two.',
  about:
    'Give any two of bars, tempo, and length to find the third. Use it to plan a song’s arrangement, fit music to picture, or find the tempo that makes a cue land on time. The tempo counts quarter notes unless you choose otherwise, which is how most music software counts even in 6/8. A conductor’s or metronome’s beat in 6/8 is often a dotted quarter, and in cut time a half note. The tempo is assumed steady throughout.',
  tags: [
    'bars to minutes',
    'measures to time',
    'how long is 32 bars',
    'tempo',
    'bpm',
    'song length',
    'time signature',
    'film scoring',
    'music production',
  ],
  equation:
    'beats per bar = top × (4 ÷ bottom) ÷ beat length in quarter notes\nseconds = bars × beats per bar × 60 ÷ BPM',
  inputs: {
    bars: f.optional(f.number({ label: 'Bars', min: 0.01, max: 100000 })),
    bpm: f.optional(f.number({ label: 'Tempo', unit: 'BPM', min: 10, max: 999 })),
    length: f.optional(
      f.text({
        label: 'Length',
        maxLength: 20,
        help: 'Minutes and seconds such as 3:20, or seconds.',
      }),
    ),
    meter: f.text({ label: 'Time signature', maxLength: 6, default: '4/4' }),
    beat: f.choice({
      label: 'Tempo counts',
      options: {
        quarter: BEATS.quarter[0],
        eighth: BEATS.eighth[0],
        dottedQuarter: BEATS.dottedQuarter[0],
        half: BEATS.half[0],
        dottedHalf: BEATS.dottedHalf[0],
        sixteenth: BEATS.sixteenth[0],
      },
      default: 'quarter',
    }),
  },
  outputs: {
    solved: f.text({ label: 'Solved for' }),
    duration: f.text({ label: 'Length' }),
    barCount: f.number({ label: 'Bars', decimals: 2 }),
    tempo: f.number({ label: 'Tempo', unit: 'BPM', decimals: 2 }),
    seconds: f.number({ label: 'Length in seconds', unit: 's', decimals: 3 }),
    perBar: f.number({ label: 'One bar', unit: 's', decimals: 3 }),
    perBeat: f.number({ label: 'One beat', unit: 'ms', decimals: 1 }),
    beats: f.number({ label: 'Total beats', decimals: 2 }),
  },
  headline: 'solved',
  solve: { inputs: ['bars', 'bpm', 'length'], count: 2 },
  compute: ({ bars, bpm, length, meter, beat }) => {
    const given = [bars, bpm, length?.trim() ? length : null].filter((v) => v !== null).length;
    check(given === 2, 'Fill in exactly two of bars, tempo, and length.');
    const m = /^\s*(\d{1,2})\s*\/\s*(1|2|4|8|16|32)\s*$/.exec(meter);
    check(m && +m[1] >= 1, 'Enter a time signature such as 4/4, 3/4, or 6/8.', 'meter');
    const perBarBeats = (+m[1] * 4) / +m[2] / BEATS[beat][1];
    const len = length?.trim() ? readTime(length) : null;
    const n = bars ?? (len! * bpm!) / 60 / perBarBeats;
    const t = bpm ?? (n * perBarBeats * 60) / len!;
    const sec = len ?? (n * perBarBeats * 60) / t;
    return {
      solved: len === null ? 'duration' : bars === null ? 'barCount' : 'tempo',
      duration: clock(sec),
      barCount: n,
      tempo: t,
      seconds: sec,
      perBar: (perBarBeats * 60) / t,
      perBeat: 60000 / t,
      beats: n * perBarBeats,
    };
  },
  examples: [
    {
      title: '96 bars at 120 BPM',
      inputs: { bars: 96, bpm: 120 },
      outputs: { duration: '3:12', seconds: 192, perBar: 2 },
    },
    {
      title: 'Bars in 30 seconds',
      inputs: { bpm: 128, length: '0:30' },
      outputs: { barCount: 16, solved: 'barCount' },
    },
    {
      title: 'Tempo to fit a cue',
      inputs: { bars: 20, length: '45' },
      outputs: { tempo: 106.6667 },
      tolerance: 0.0001,
    },
    {
      title: '6/8 counted in dotted quarters',
      inputs: { bars: 40, bpm: 60, meter: '6/8', beat: 'dottedQuarter' },
      outputs: { duration: '1:20', beats: 80 },
    },
    {
      title: 'Waltz',
      inputs: { bars: 100, bpm: 90, meter: '3/4' },
      outputs: { duration: '3:20' },
    },
  ],
  refusals: [
    { inputs: { bars: 8 }, message: 'exactly two' },
    { inputs: { bars: 8, bpm: 100, meter: '4/5' }, message: 'time signature' },
  ],
});

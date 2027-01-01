import { defineFormula, f } from 'formulast';

const NOTES: [string, number][] = [
  ['Whole (1/1)', 4],
  ['Half (1/2)', 2],
  ['Quarter (1/4)', 1],
  ['Eighth (1/8)', 0.5],
  ['16th (1/16)', 0.25],
  ['32nd (1/32)', 0.125],
  ['64th (1/64)', 0.0625],
];

export default defineFormula({
  title: 'BPM to delay time',
  summary:
    'Converts a tempo in beats per minute into delay times for straight, dotted, and triplet notes.',
  about:
    'Setting echo, reverb pre-delay, and compressor release to note lengths keeps effects in time with the music. A dotted note lasts one and a half times as long, and a triplet two thirds. The frequency column is for syncing LFOs and tremolo. Tempo is counted in quarter notes, as most music software does.',
  tags: [
    'bpm',
    'delay time',
    'tempo',
    'milliseconds',
    'dotted eighth',
    'triplet',
    'lfo',
    'reverb',
    'music production',
    'what delay time for my tempo',
  ],
  equation:
    'quarter note (ms) = 60,000 ÷ BPM\ndotted = straight × 1.5\ntriplet = straight × 2 ÷ 3\nfrequency (Hz) = 1,000 ÷ ms',
  inputs: {
    bpm: f.number({ label: 'Tempo', unit: 'BPM', min: 10, max: 999 }),
    beatsPerBar: f.integer({
      label: 'Quarter-note beats per bar',
      min: 1,
      max: 32,
      default: 4,
      advanced: true,
    }),
    sampleRate: f.integer({
      label: 'Sample rate',
      unit: 'Hz',
      min: 8000,
      max: 384000,
      default: 48000,
      advanced: true,
    }),
  },
  outputs: {
    quarter: f.number({ label: 'Quarter note', unit: 'ms', decimals: 1 }),
    eighth: f.number({ label: 'Eighth note', unit: 'ms', decimals: 1 }),
    dottedEighth: f.number({ label: 'Dotted eighth', unit: 'ms', decimals: 1 }),
    bar: f.number({ label: 'One bar', unit: 'ms', decimals: 1 }),
    samplesPerBeat: f.number({ label: 'Samples per beat', decimals: 0 }),
    times: f.table({
      label: 'Delay times',
      columns: {
        note: f.text({ label: 'Note' }),
        straight: f.number({ label: 'Straight', unit: 'ms', decimals: 1 }),
        dotted: f.number({ label: 'Dotted', unit: 'ms', decimals: 1 }),
        triplet: f.number({ label: 'Triplet', unit: 'ms', decimals: 1 }),
        hz: f.number({ label: 'Rate', unit: 'Hz', decimals: 2 }),
      },
    }),
  },
  compute: ({ bpm, beatsPerBar, sampleRate }) => {
    const q = 60000 / bpm;
    return {
      quarter: q,
      eighth: q / 2,
      dottedEighth: q * 0.75,
      bar: q * beatsPerBar,
      samplesPerBeat: (sampleRate * 60) / bpm,
      times: NOTES.map(([note, b]) => ({
        note,
        straight: q * b,
        dotted: q * b * 1.5,
        triplet: ((q * b) / 3) * 2,
        hz: 1000 / (q * b),
      })),
    };
  },
  examples: [
    {
      title: '120 BPM',
      inputs: { bpm: 120 },
      outputs: {
        quarter: 500,
        dottedEighth: 375,
        bar: 2000,
        samplesPerBeat: 24000,
        times: [
          { straight: 2000 },
          { triplet: 666.667 },
          { hz: 2 },
          {},
          {},
          {},
          { straight: 31.25 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: '128 BPM house',
      inputs: { bpm: 128 },
      outputs: { quarter: 468.75, eighth: 234.375, dottedEighth: 351.5625 },
    },
    {
      title: 'Waltz at 90 BPM',
      inputs: { bpm: 90, beatsPerBar: 3, sampleRate: 44100 },
      outputs: { bar: 2000, samplesPerBeat: 29400 },
    },
  ],
});

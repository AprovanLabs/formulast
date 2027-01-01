import { defineFormula, f, refuse, round } from 'formulast';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const FLATS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

const name = (midi: number, flats = false) =>
  `${(flats ? FLATS : NAMES)[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;

export default defineFormula({
  title: 'What frequency is this note?',
  summary:
    'Converts a musical note to its frequency, or a frequency to the nearest note, in equal temperament.',
  about:
    'In twelve-tone equal temperament each semitone multiplies the frequency by the twelfth root of two, so an octave doubles it. Type a note such as A4, C#3, or Bb2, where C4 is middle C, or type a frequency in hertz to find the nearest note and how many cents sharp or flat it is. Concert pitch is usually A4 = 440 Hz; some orchestras tune to 442 or 443. The wavelength in air helps when placing acoustic treatment or tuning instruments.',
  tags: [
    'note frequency',
    'pitch',
    'hz',
    'midi note',
    'tuning',
    'cents',
    'equal temperament',
    'a440',
    'music',
    'audio',
  ],
  equation:
    'frequency = A4 × 2^((MIDI − 69) ÷ 12)\nMIDI = 69 + 12 × log₂(frequency ÷ A4)\ncents = 1,200 × log₂(f₂ ÷ f₁)\nwavelength = 343 m/s ÷ frequency',
  sources: [
    { title: 'ISO 16:1975, Acoustics — Standard tuning frequency (Standard musical pitch)' },
  ],
  inputs: {
    value: f.text({
      label: 'Note or frequency',
      maxLength: 16,
      help: 'Such as A4, F#3, Eb5, or 261.6.',
    }),
    reference: f.number({
      label: 'Reference pitch for A4',
      unit: 'Hz',
      min: 380,
      max: 500,
      default: 440,
    }),
    transpose: f.integer({
      label: 'Transpose',
      unit: 'semitones',
      min: -48,
      max: 48,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    answer: f.text({ label: 'Result' }),
    note: f.text({ label: 'Note' }),
    frequency: f.number({ label: 'Frequency of the note', unit: 'Hz', decimals: 2 }),
    cents: f.number({ label: 'Offset from the note', unit: 'cents', decimals: 1 }),
    midi: f.integer({ label: 'MIDI note number' }),
    wavelength: f.number({ label: 'Wavelength in air', unit: 'm', decimals: 3 }),
    period: f.number({ label: 'Period', unit: 'ms', decimals: 3 }),
    octaves: f.table({
      label: 'Same note in other octaves',
      columns: {
        name: f.text({ label: 'Note' }),
        hz: f.number({ label: 'Frequency', unit: 'Hz', decimals: 2 }),
      },
    }),
  },
  compute: ({ value, reference, transpose }) => {
    const t = value.trim().replace(/\s*hz$/i, '');
    const hz = (m: number) => reference * 2 ** ((m - 69) / 12);
    const n = /^([a-g])(##|bb|[#♯b♭]?)(-?\d)$/i.exec(t);
    let midi: number;
    let cents = 0;
    let flats = false;
    if (n) {
      const acc = n[2].replace(/♯/, '#').replace(/♭/, 'b');
      flats = acc.startsWith('b');
      const shift = acc.startsWith('#') ? acc.length : -acc.length;
      midi = (+n[3] + 1) * 12 + STEP[n[1].toLowerCase()] + shift;
    } else if (/^\d*\.?\d+$/.test(t) && +t >= 8 && +t <= 25000) {
      const exact = 69 + 12 * Math.log2(+t / reference);
      midi = Math.round(exact);
      cents = (exact - midi) * 100;
    } else refuse('Enter a note such as A4 or C#3, or a frequency from 8 to 25,000 Hz.', 'value');
    midi += transpose;
    const fr = hz(midi);
    const note = name(midi, flats);
    const c = round(cents, 1);
    return {
      answer: n
        ? `${round(fr, 2)} Hz`
        : Math.abs(c) < 0.5
          ? note
          : `${note} ${c > 0 ? '+' : '−'}${Math.abs(c)} cents`,
      note,
      frequency: fr,
      cents,
      midi,
      wavelength: 343 / fr,
      period: 1000 / fr,
      octaves: [1, 2, 3, 4, 5, 6, 7].map((o) => {
        const m = (o + 1) * 12 + (((midi % 12) + 12) % 12);
        return { name: name(m, flats), hz: hz(m) };
      }),
    };
  },
  examples: [
    {
      title: 'Middle C',
      inputs: { value: 'C4' },
      outputs: { answer: '261.63 Hz', frequency: 261.6256, midi: 60, wavelength: 1.311 },
      tolerance: 0.0005,
    },
    {
      title: 'Low E on a guitar',
      inputs: { value: 'E2' },
      outputs: { frequency: 82.4069, midi: 40 },
      tolerance: 0.0001,
    },
    {
      title: 'B flat at A = 442 Hz',
      inputs: { value: 'Bb3', reference: 442 },
      outputs: { note: 'B♭3', frequency: 234.1413, midi: 58 },
      tolerance: 0.0001,
    },
    {
      title: 'Which note is 445 Hz?',
      inputs: { value: '445' },
      outputs: { answer: 'A4 +19.6 cents', cents: 19.5622, midi: 69 },
      tolerance: 0.0001,
    },
    {
      title: '60 Hz hum',
      inputs: { value: '60 Hz' },
      outputs: { note: 'B1', cents: -49.3629 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { value: 'H2' }, message: 'A4' }],
});

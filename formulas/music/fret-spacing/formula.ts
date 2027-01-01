import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Fret spacing',
  summary: 'Gives the position of every fret on a standard or multiscale neck.',
  about:
    'In equal temperament each fret shortens the vibrating string by the same ratio, the twelfth root of two for the usual twelve frets per octave. Distances run from the inside edge of the nut to the center of each fret. The old "rule of 18" divides by 17.817 for the same result. On a multiscale (fanned fret) neck, the bass and treble sides have different scale lengths and one fret sits square to the centerline; the nut and bridge offsets show how far each side is shifted. Positions are theoretical and leave out saddle compensation for string stiffness.',
  tags: [
    'fret calculator',
    'fret positions',
    'where do the frets go',
    'scale length',
    'luthier',
    'multiscale',
    'fanned frets',
    'rule of 18',
    'guitar building',
  ],
  equation: 'distance from nut = L × (1 − 2^(−n ÷ N))\nremaining string = L × 2^(−n ÷ N)',
  sources: [{ title: 'StewMac fret calculator', url: 'https://www.stewmac.com/fret-calculator/' }],
  inputs: {
    units: f.choice({
      label: 'Units',
      options: { inch: 'Inches', mm: 'Millimeters' },
      default: 'inch',
    }),
    scale: f.number({
      label: 'Scale length',
      unit: 'in',
      min: 5,
      max: 80,
      follows: { units: { mm: { unit: 'mm', min: 120, max: 2000 } } },
      help: 'Nut to bridge saddle. On a multiscale neck, the treble side.',
    }),
    frets: f.integer({ label: 'Number of frets', min: 1, max: 60, default: 22 }),
    multiscale: f.boolean({ label: 'Multiscale neck', default: false }),
    bassScale: f.number({
      label: 'Bass side scale length',
      unit: 'in',
      min: 5,
      max: 80,
      default: 27,
      when: { multiscale: true },
      follows: { units: { mm: { unit: 'mm', min: 120, max: 2000, default: 686 } } },
    }),
    neutral: f.integer({
      label: 'Perpendicular fret',
      min: 0,
      max: 60,
      default: 8,
      when: { multiscale: true },
      help: 'The fret square to the centerline. 0 puts the nut square.',
    }),
    divisions: f.integer({
      label: 'Frets per octave',
      min: 5,
      max: 53,
      default: 12,
      advanced: true,
    }),
  },
  outputs: {
    octave: f.number({
      label: 'Octave fret from nut',
      unit: 'in',
      decimals: 3,
      follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
    }),
    first: f.number({
      label: 'First fret from nut',
      unit: 'in',
      decimals: 3,
      follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
    }),
    last: f.number({
      label: 'Last fret from nut',
      unit: 'in',
      decimals: 3,
      follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
    }),
    nutOffset: f.optional(
      f.number({
        label: 'Bass nut setback',
        unit: 'in',
        decimals: 3,
        help: 'How far the bass end of the nut sits behind the treble end.',
        follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
      }),
    ),
    bridgeOffset: f.optional(
      f.number({
        label: 'Bass bridge setback',
        unit: 'in',
        decimals: 3,
        help: 'How far the bass end of the bridge sits behind the treble end.',
        follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
      }),
    ),
    table: f.table({
      label: 'Fret positions',
      columns: {
        fret: f.integer({ label: 'Fret' }),
        fromNut: f.number({
          label: 'From nut',
          unit: 'in',
          decimals: 3,
          follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
        }),
        gap: f.number({
          label: 'From previous',
          unit: 'in',
          decimals: 3,
          follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
        }),
        toBridge: f.number({
          label: 'To bridge',
          unit: 'in',
          decimals: 3,
          follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
        }),
        bassFromNut: f.optional(
          f.number({
            label: 'Bass from nut',
            unit: 'in',
            decimals: 3,
            follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
          }),
        ),
        bassGap: f.optional(
          f.number({
            label: 'Bass from previous',
            unit: 'in',
            decimals: 3,
            follows: { units: { mm: { unit: 'mm', decimals: 2 } } },
          }),
        ),
      },
    }),
  },
  compute: ({ scale, frets, multiscale, bassScale, neutral, divisions }) => {
    const at = (L: number, n: number) => L * (1 - 2 ** (-n / divisions));
    if (multiscale)
      check(neutral <= frets, 'The perpendicular fret must be on the neck.', 'neutral');
    const table = Array.from({ length: frets }, (_, i) => {
      const n = i + 1;
      const d = at(scale, n);
      const b = at(bassScale, n);
      return {
        fret: n,
        fromNut: d,
        gap: d - at(scale, i),
        toBridge: scale - d,
        bassFromNut: multiscale ? b : null,
        bassGap: multiscale ? b - at(bassScale, i) : null,
      };
    });
    const diff = bassScale - scale;
    return {
      octave: scale / 2,
      first: at(scale, 1),
      last: at(scale, frets),
      nutOffset: multiscale ? at(diff, neutral) : null,
      bridgeOffset: multiscale ? diff - at(diff, neutral) : null,
      table,
    };
  },
  examples: [
    {
      title: '25.5 inch guitar',
      inputs: { scale: 25.5 },
      outputs: { octave: 12.75, first: 1.4312, last: 18.3443 },
      tolerance: 0.0001,
    },
    {
      title: '650 mm classical, five frets',
      inputs: { units: 'mm', scale: 650, frets: 5 },
      outputs: {
        table: [
          { fromNut: 36.48 },
          { fromNut: 70.92 },
          { fromNut: 103.42 },
          { fromNut: 134.1 },
          { fromNut: 163.05 },
        ],
      },
      tolerance: 0.01,
    },
    {
      title: 'Multiscale 25.5 to 27 inch',
      inputs: { scale: 25.5, multiscale: true, bassScale: 27, neutral: 12, frets: 24 },
      outputs: { nutOffset: 0.75, bridgeOffset: 0.75 },
    },
  ],
  refusals: [
    { inputs: { scale: 25, multiscale: true, frets: 10, neutral: 12 }, message: 'perpendicular' },
  ],
});

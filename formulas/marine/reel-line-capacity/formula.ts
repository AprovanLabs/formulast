import { check, defineFormula, f } from 'formulast';

const len = { unit: 'yd', follows: { units: { m: { unit: 'm' } } } };
const dia = {
  unit: 'in',
  min: 0.002,
  max: 0.2,
  follows: { units: { m: { unit: 'mm', min: 0.05, max: 5 } } },
};

export default defineFormula({
  title: 'Reel line capacity',
  summary:
    'Converts a reel’s rated line capacity to a line of another diameter, and sizes backing.',
  about:
    'A spool holds a fixed volume of line, so the length it takes varies inversely with the square of the diameter. Use the measured diameters from the line makers, since lines of the same breaking strength differ widely and braid is far thinner than monofilament. Braid also packs differently with tension, so treat conversions between line types as approximate.',
  tags: [
    'spool capacity',
    'fishing line',
    'braid capacity',
    'line backing',
    'how much line on my reel',
    'fishing reel',
    'mono to braid',
  ],
  equation:
    'new capacity = rated capacity × (rated diameter ÷ new diameter)²\nbacking = (1 − main line ÷ main capacity) × backing capacity',
  inputs: {
    units: f.choice({
      label: 'Units',
      default: 'yd',
      options: { yd: 'Yards and inches', m: 'Meters and millimeters' },
    }),
    rated: f.number({ label: 'Rated capacity', ...len, min: 1, max: 20000 }),
    ratedDia: f.number({ label: 'Diameter of the rated line', ...dia }),
    newDia: f.number({ label: 'Diameter of your line', ...dia }),
    main: f.optional(
      f.number({
        label: 'Length of your line to spool',
        ...len,
        min: 1,
        max: 20000,
        help: 'Fill in to work out backing under a shorter top shot.',
      }),
    ),
    backDia: f.optional(
      f.number({
        label: 'Diameter of backing',
        ...dia,
        help: 'Leave empty to use the rated line.',
      }),
    ),
  },
  outputs: {
    capacity: f.number({ label: 'Capacity with your line', ...len, decimals: 0 }),
    change: f.percent({ label: 'Change from rated capacity', decimals: 0 }),
    backing: f.optional(f.number({ label: 'Backing to fill the spool', ...len, decimals: 0 })),
    filled: f.optional(f.percent({ label: 'Share of spool taken by your line', decimals: 0 })),
  },
  compute: ({ rated, ratedDia, newDia, main, backDia }) => {
    const cap = (d: number) => rated * (ratedDia / d) ** 2;
    const capacity = cap(newDia);
    if (main !== null)
      check(main <= capacity * (1 + 1e-12), 'That is more line than the spool holds.', 'main');
    const used = main === null ? null : Math.min(1, main / capacity);
    return {
      capacity,
      change: (capacity / rated - 1) * 100,
      backing: used === null ? null : (1 - used) * cap(backDia ?? ratedDia),
      filled: used === null ? null : used * 100,
    };
  },
  examples: [
    {
      title: 'Thinner line',
      inputs: { rated: 200, ratedDia: 0.012, newDia: 0.01 },
      outputs: { capacity: 288, change: 44 },
    },
    {
      title: 'Braid over mono backing',
      inputs: { rated: 240, ratedDia: 0.014, newDia: 0.007, main: 300 },
      outputs: { capacity: 960, backing: 165, filled: 31.25 },
    },
    {
      title: 'Metric spool',
      inputs: { units: 'm', rated: 150, ratedDia: 0.25, newDia: 0.3, main: 50, backDia: 0.2 },
      outputs: { capacity: 104.1666667, backing: 121.875 },
    },
  ],
});

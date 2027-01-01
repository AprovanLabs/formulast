import { check, defineFormula, f } from 'formulast';
import { choices, circleArea, down, filamentDiameter, need } from '../_shared/common';

const MATERIALS = {
  pla: ['PLA', 1.24],
  petg: ['PETG', 1.27],
  abs: ['ABS', 1.04],
  asa: ['ASA', 1.07],
  tpu: ['TPU', 1.21],
  nylon: ['Nylon (PA)', 1.14],
  pc: ['Polycarbonate (PC)', 1.2],
  pp: ['Polypropylene (PP)', 0.9],
  pva: ['PVA', 1.23],
} as const satisfies Record<string, readonly [string, number]>;

const grams = (label: string, help?: string) => f.number({ label, unit: 'g', help });
const metres = (label: string) => f.number({ label, unit: 'm' });

export default defineFormula({
  title: 'Filament remaining',
  summary:
    'Finds the length and weight of 3D printing filament left on a spool and whether a print will fit.',
  about:
    'Weigh a partly used spool and subtract the empty spool to see how much filament is left. Empty 1 kg spools differ a lot between brands, so weigh one or look up the maker’s figure. You can also convert directly between grams and metres. Length follows from the cross-section of the strand and the density of the plastic. The built-in densities are typical values. Blends and filled filaments vary, so use the figure from the data sheet when you have it. Leave a little margin, since slicer estimates and spool weights are approximate.',
  tags: [
    'filament length',
    '3d printing',
    'spool weight',
    'grams to meters',
    'filament converter',
    'pla',
    'petg',
    'do i have enough filament',
    'how much filament is left',
  ],
  equation:
    'filament weight = spool on scale − empty spool\ngrams per metre = π × (diameter ÷ 2)² × density\nlength = weight ÷ grams per metre',
  sources: [
    {
      title: 'BnB3D, Filament length and weight converter (typical densities)',
      url: 'https://bnb3d.eu/en/3d-printing-calculators/filament-length',
    },
  ],
  inputs: {
    known: f.choice({
      label: 'What you know',
      default: 'spool',
      options: {
        spool: 'Weight of the whole spool',
        weight: 'Weight of the filament alone',
        length: 'Length of filament',
      },
    }),
    gross: f.optional(
      f.number({
        label: 'Spool on the scale',
        unit: 'g',
        min: 1,
        max: 50000,
        when: { known: 'spool' },
      }),
    ),
    tare: f.optional(
      f.number({
        label: 'Empty spool weight',
        unit: 'g',
        min: 0,
        max: 20000,
        when: { known: 'spool' },
        help: 'Often printed on the spool or listed by the maker.',
      }),
    ),
    net: f.optional(
      f.number({
        label: 'Filament weight',
        unit: 'g',
        min: 0.1,
        max: 50000,
        when: { known: 'weight' },
      }),
    ),
    length: f.optional(
      f.number({
        label: 'Filament length',
        unit: 'm',
        min: 0.01,
        max: 50000,
        when: { known: 'length' },
      }),
    ),
    material: f.choice({
      label: 'Material',
      default: 'pla',
      options: choices(MATERIALS, 'Other (enter density)'),
    }),
    density: f.optional(
      f.number({
        label: 'Density',
        unit: 'g/cm³',
        min: 0.5,
        max: 10,
        when: { material: 'custom' },
      }),
    ),
    diameter: filamentDiameter(),
    printBy: f.choice({
      label: 'Print needs given in',
      default: 'g',
      options: { g: 'Grams', m: 'Metres' },
    }),
    printGrams: f.optional(
      f.number({
        label: 'Filament for one print',
        unit: 'g',
        min: 0.1,
        max: 50000,
        when: { printBy: 'g' },
        help: 'Optional. From your slicer.',
      }),
    ),
    printMetres: f.optional(
      f.number({
        label: 'Filament for one print',
        unit: 'm',
        min: 0.01,
        max: 50000,
        when: { printBy: 'm' },
        help: 'Optional. From your slicer.',
      }),
    ),
  },
  outputs: {
    metresLeft: metres('Filament length'),
    gramsLeft: grams('Filament weight'),
    verdict: f.optional(f.text({ label: 'Enough for the print?' })),
    spare: f.optional(grams('Left after one print')),
    spareMetres: f.optional(metres('Length left after one print')),
    short: f.optional(grams('Shortfall')),
    shortMetres: f.optional(metres('Length short')),
    copies: f.optional(f.integer({ label: 'Prints possible' })),
    volume: f.number({ label: 'Volume', unit: 'cm³' }),
    perMetre: f.number({ label: 'Weight per metre', unit: 'g/m', decimals: 2 }),
    densityUsed: f.number({ label: 'Density used', unit: 'g/cm³', decimals: 2 }),
  },
  headline: { known: { length: 'gramsLeft' } },
  compute: (i) => {
    const rho =
      i.material === 'custom' ? need(i.density, 'density', 'density') : MATERIALS[i.material][1];
    const k = circleArea(i.diameter) * rho;
    let g: number;
    if (i.known === 'spool') {
      const gross = need(i.gross, 'gross', 'weight of the spool on the scale');
      const tare = need(i.tare, 'tare', 'weight of the empty spool');
      check(gross > tare, 'The spool on the scale must weigh more than the empty spool.', 'tare');
      g = gross - tare;
    } else if (i.known === 'weight') g = need(i.net, 'net', 'filament weight');
    else g = need(i.length, 'length', 'filament length') * k;
    const use =
      i.printBy === 'g' ? i.printGrams : i.printMetres === null ? null : i.printMetres * k;
    const left = use === null ? null : g - use;
    const enough = left !== null && left >= -1e-9;
    const spare = enough ? Math.max(0, left as number) : null;
    const short = left !== null && !enough ? -left : null;
    return {
      metresLeft: g / k,
      gramsLeft: g,
      verdict: use === null ? null : enough ? 'Yes' : 'No',
      spare,
      spareMetres: spare === null ? null : spare / k,
      short,
      shortMetres: short === null ? null : short / k,
      copies: use === null ? null : down(g / use),
      volume: g / rho,
      perMetre: k,
      densityUsed: rho,
    };
  },
  examples: [
    {
      title: 'Half-used PLA spool',
      inputs: { gross: 520, tare: 200, printGrams: 85 },
      outputs: { gramsLeft: 320, metresLeft: 107.290758, spare: 235, copies: 3, verdict: 'Yes' },
      tolerance: 0.00001,
    },
    {
      title: 'Too little PETG for a 100 m print',
      inputs: { known: 'weight', net: 250, material: 'petg', printBy: 'm', printMetres: 100 },
      outputs: { metresLeft: 81.840883, short: 55.470798, shortMetres: 18.159117, copies: 0 },
      tolerance: 0.00001,
    },
    {
      title: '1 kg of 2.85 mm PLA',
      inputs: { known: 'weight', net: 1000, diameter: 2.85 },
      outputs: { metresLeft: 126.4 },
      tolerance: 0.05,
    },
    {
      title: '100 m of ABS',
      inputs: { known: 'length', length: 100, material: 'abs' },
      outputs: { gramsLeft: 250.149315, volume: 240.528188 },
      tolerance: 0.00001,
    },
    {
      title: 'Filled filament at 1.5 g/cm³',
      inputs: { known: 'weight', net: 500, material: 'custom', density: 1.5 },
      outputs: { metresLeft: 138.583896, perMetre: 3.607923 },
      tolerance: 0.00001,
    },
  ],
  refusals: [
    { inputs: { gross: 520 }, message: 'empty spool' },
    { inputs: { gross: 150, tare: 200 }, message: 'weigh more' },
  ],
});

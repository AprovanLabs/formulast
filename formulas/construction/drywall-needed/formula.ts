import { check, defineFormula, f } from 'formulast';
import {
  areaOut,
  areas,
  cost,
  costOf,
  dim,
  FT,
  price,
  SQFT,
  scale,
  sized,
  unitsInput,
  up,
  waste,
} from '../_shared/units';

const SHEETS = {
  auto: ['Typical for the units', 0, 0],
  m24: ['1.2 × 2.4 m', 1.2, 2.4],
  m27: ['1.2 × 2.7 m', 1.2, 2.7],
  m30: ['1.2 × 3.0 m', 1.2, 3.0],
  f8: ['4 × 8 ft', 4 * FT, 8 * FT],
  f10: ['4 × 10 ft', 4 * FT, 10 * FT],
  f12: ['4 × 12 ft', 4 * FT, 12 * FT],
} as const;
type Sheet = keyof typeof SHEETS;

export default defineFormula({
  title: 'Drywall needed',
  summary: 'Estimates drywall sheets, screws, tape, and joint compound for a room.',
  about:
    'Divides the wall and ceiling area by the size of one sheet and adds waste. Many installers skip deducting small openings because the offcuts around them go unused. Accessories follow USG’s estimating rates per 1,000 ft² of board: about 1,000 screws on 16 in framing, 370 ft of tape, and 10 gallons of all-purpose premixed compound. Tape and compound cover the outer layer only.',
  tags: [
    'drywall',
    'plasterboard',
    'sheetrock',
    'gypsum board',
    'wallboard',
    'joint compound',
    'renovation',
    'diy',
    'how much drywall do i need',
  ],
  equation:
    'area = 2 × (length + width) × height (+ ceiling) − openings\nsheets = ceil(area × layers × (1 + waste) ÷ sheet area)',
  sources: [
    { title: 'USG Sheetrock Brand Installation and Finishing Guide (J371)' },
    { title: 'Gypsum Construction Handbook, Estimating Materials' },
  ],
  inputs: {
    units: unitsInput(),
    length: dim('Room length', 'm', 'ft'),
    width: dim('Room width', 'm', 'ft'),
    height: sized('Wall height', 'm', 'ft', 2.4, 8, 0.1, 100),
    ceiling: f.boolean({ label: 'Include the ceiling', default: true }),
    sheet: f.choice({
      label: 'Sheet size',
      default: 'auto',
      help: 'Typical means 1.2 × 2.4 m or 4 × 8 ft.',
      options: Object.fromEntries(Object.entries(SHEETS).map(([k, v]) => [k, v[0]])) as Record<
        Sheet,
        string
      >,
    }),
    openings: f.number({
      label: 'Openings to deduct',
      min: 0,
      max: 1e7,
      default: 0,
      help: 'In m² or ft².',
    }),
    layers: f.integer({ label: 'Layers', min: 1, max: 4, default: 1, advanced: true }),
    extra: waste(10),
    priceEach: price('Price per sheet'),
  },
  outputs: {
    sheets: f.integer({ label: 'Sheets needed' }),
    sheetSize: f.text({ label: 'Sheet size' }),
    ...areaOut,
    screws: f.integer({ label: 'Screws (approx.)' }),
    tape: f.text({ label: 'Joint tape (approx.)' }),
    compound: f.text({ label: 'Premixed joint compound (approx.)' }),
    cost,
  },
  compute: (i) => {
    const s = scale(i.units);
    const [l, w, h] = [s.long(i.length), s.long(i.width), s.long(s.pick(i.height, 2.4, 8))];
    const area = 2 * (l + w) * h + (i.ceiling ? l * w : 0) - s.area(i.openings);
    check(area > 0, 'The openings are as large as the surface.', 'openings');
    const [sheetSize, a, b] = SHEETS[i.sheet === 'auto' ? (s.us ? 'f8' : 'm24') : i.sheet];
    const sheets = up((area * i.layers * (1 + i.extra / 100)) / (a * b));
    const sqft = area / SQFT;
    return {
      sheets,
      sheetSize,
      ...areas(area),
      screws: up((sqft * i.layers) / 10) * 10,
      tape: s.us ? `${up(sqft * 0.37)} ft` : `${up(sqft * 0.37 * FT)} m`,
      compound: s.us ? `${(sqft * 0.01).toFixed(1)} gal` : `${(sqft * 0.037854).toFixed(0)} L`,
      cost: costOf(i.priceEach, sheets),
    };
  },
  examples: [
    {
      title: '4 × 3 m room',
      inputs: { length: 4, width: 3 },
      outputs: { areaM2: 45.6, sheets: 18 },
    },
    {
      title: '12 × 12 ft room',
      inputs: { units: 'imperial', length: 12, width: 12, height: 8 },
      outputs: { areaFt2: 528, sheets: 19, screws: 530, tape: '196 ft' },
    },
    {
      title: 'Walls only, 4 × 12 sheets',
      inputs: {
        units: 'imperial',
        length: 20,
        width: 10,
        height: 8,
        ceiling: false,
        sheet: 'f12',
        extra: 0,
      },
      outputs: { areaFt2: 480, sheets: 10 },
    },
  ],
});

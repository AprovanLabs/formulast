import { defineFormula, f } from 'formulast';
import { LB, labels, M, measure, must, SQFT, unitsInput, up, waste } from '../_shared/measures';

// ft² covered by a 50 lb bag, low end of the published range.
const TROWELS = {
  auto: ['Choose by tile size', 0],
  quarter: ['6 mm (¼ in) square notch', 90],
  threeEighths: ['6 × 10 mm (¼ × ⅜ in) square notch', 60],
  half: ['13 mm (½ in) square notch', 42],
  uNotch: ['19 × 14 mm (¾ × 9/16 in) U-notch at 45°', 34],
  custom: ['Custom coverage', 0],
} as const;
type Trowel = keyof typeof TROWELS;

const RATE = measure('kg/m²', 'lb/ft²', LB / SQFT);
const COVER = measure('m² per bag', 'ft² per bag', SQFT);

export default defineFormula({
  title: 'Grout and thinset',
  summary: 'Estimates how much grout and thinset mortar a tiling job needs, in weight and bags.',
  about:
    'Grout fills the joints around each tile to its full thickness. The estimate uses the formula printed on Mapei data sheets, with 1.6 kg of grout per liter of joint. Thinset use depends on the trowel. Coverage figures are the low end of the ranges Custom Building Products publishes for a 50 lb bag of standard mortar. Left on automatic, the longest side picks the notch: under 20 cm (about 8 in) takes ¼ in, up to 40 cm (about 16 in) takes ⅜ in, and anything longer takes ½ in. Lightweight mortars cover more per kilogram, so enter the coverage from your bag. Back-buttering large tiles uses extra mortar.',
  tags: [
    'grout',
    'thinset',
    'thin-set',
    'tile adhesive',
    'tile mortar',
    'tiling',
    'trowel size',
    'bathroom',
    'how much grout do i need',
    'how much thinset do i need',
  ],
  equation:
    'grout (kg/m²) = (A + B) ÷ (A × B) × C × D × 1.6\nA, B = tile sides, C = thickness, D = joint width, all in mm\nmortar = area ÷ coverage per bag',
  sources: [
    {
      title: 'Mapei, Kerapoxy Easy Design technical data sheet, grout consumption formula',
      url: 'https://cdnmedia.mapei.com/docs/librariesprovider12/products-documents/1_09001_kerapoxy-easy-design_en-gb_acea1487468a46e2acd394704a78f86d.pdf',
    },
    {
      title: 'Custom Building Products, VersaBond coverage chart',
      url: 'https://www.custombuildingproducts.com/products/versabond-professional-thin-set-mortar-2',
    },
  ],
  inputs: {
    units: unitsInput('m², mm', 'ft², in'),
    area: M.area.need('Area to tile', 0.1, 100000),
    tileLength: M.mm.need('Tile length', 10, 3500, { us: [0.4, 140] }),
    tileWidth: M.mm.need('Tile width', 10, 3500, { us: [0.4, 140] }),
    thickness: M.mm.def('Tile thickness', 9, 0.375, 2, 100, { us: [0.08, 4] }),
    joint: M.mm.def('Joint width', 3, 0.125, 0.5, 30, { us: [0.02, 1.2] }),
    trowel: f.choice({ label: 'Trowel', default: 'auto', options: labels(TROWELS) }),
    coverage: COVER.opt('Coverage of one mortar bag', 0.1, 500, { when: { trowel: 'custom' } }),
    waste: waste(10, 'Extra for mixing losses and uneven surfaces.'),
    groutBag: M.kg.def('Grout bag size', 5, 25, 0.5, 100),
    mortarBag: M.kg.def('Mortar bag size', 20, 50, 1, 100),
    density: f.number({
      label: 'Grout density factor',
      unit: 'kg/L',
      min: 0.8,
      max: 2.5,
      step: 0.05,
      default: 1.6,
      advanced: true,
    }),
  },
  outputs: {
    grout: M.kg.out('Grout needed', 1),
    groutBags: f.integer({ label: 'Bags of grout' }),
    mortar: M.kg.out('Thinset needed', 1),
    mortarBags: f.integer({ label: 'Bags of thinset' }),
    groutRate: RATE.out('Grout per unit area, before waste', 2, { decimals: 3 }),
    used: f.text({ label: 'Trowel assumed' }),
  },
  compute: (i) => {
    const u = i.units;
    const area = M.area.si(i.area, u);
    const a = M.mm.si(i.tileLength, u);
    const b = M.mm.si(i.tileWidth, u);
    const rate = ((a + b) / (a * b)) * M.mm.si(i.thickness, u) * M.mm.si(i.joint, u) * i.density;
    const k = 1 + i.waste / 100;
    const grout = rate * area * k;
    const bag = M.kg.si(i.mortarBag, u);
    const side = Math.max(a, b);
    // Allow for nominal sizes such as 200 mm for 8 in.
    const trowel: Trowel =
      i.trowel !== 'auto'
        ? i.trowel
        : side < 200
          ? 'quarter'
          : side <= 400
            ? 'threeEighths'
            : 'half';
    const perKg =
      trowel === 'custom'
        ? COVER.si(must(i.coverage, 'coverage', 'coverage of one bag'), u) / bag
        : (TROWELS[trowel][1] * SQFT) / (50 * LB);
    const mortar = (area * k) / perKg;
    return {
      grout: M.kg.show(grout, u),
      groutBags: up(grout / M.kg.si(i.groutBag, u)),
      mortar: M.kg.show(mortar, u),
      mortarBags: up(mortar / bag),
      groutRate: RATE.show(rate, u),
      used: TROWELS[trowel][0],
    };
  },
  examples: [
    {
      title: '10 m² of 300 mm floor tile',
      inputs: { area: 10, tileLength: 300, tileWidth: 300, thickness: 10 },
      // 0.32 × 11 = 3.52; mortar 11 / (60 ft² / 50 lb) = 11 × 4.0687 = 44.756
      outputs: { groutRate: 0.32, grout: 3.52, groutBags: 1, mortar: 44.7557, mortarBags: 3 },
      tolerance: 0.001,
    },
    {
      title: '120 ft² of 12 × 24 in tile',
      inputs: { units: 'imperial', area: 120, tileLength: 24, tileWidth: 12, waste: 0 },
      // 0.125 × 0.375 × 0.125 × 1.6 × 25.4 = 0.2381 kg/m²
      outputs: { groutRate: 0.048772, grout: 5.8526, mortar: 142.857, mortarBags: 3 },
      tolerance: 0.001,
    },
    {
      title: 'Mosaic with custom mortar coverage',
      inputs: {
        area: 6,
        tileLength: 100,
        tileWidth: 100,
        thickness: 10,
        joint: 5,
        trowel: 'custom',
        coverage: 5,
        waste: 0,
      },
      outputs: { groutRate: 1.6, grout: 9.6, groutBags: 2, mortar: 24, mortarBags: 2 },
    },
  ],
  refusals: [
    { inputs: { area: 5, tileLength: 300, tileWidth: 300, trowel: 'custom' }, message: 'coverage' },
  ],
});

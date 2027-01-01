import { check, defineFormula, f } from 'formulast';
import { byUnits, dim, inUs, scale, unitsInput } from '../_shared/units';

const R_PER_RSI = 5.678263;
// Typical US R-value per inch.
const MATERIALS = {
  fiberglass: ['Fiberglass batts (R-3.5/in)', 3.5],
  mineralWool: ['Mineral wool batts (R-3.4/in)', 3.4],
  cellulose: ['Loose-fill cellulose (R-3.4/in)', 3.4],
  blownGlass: ['Loose-fill fiberglass (R-3.1/in)', 3.1],
  openCell: ['Open-cell spray foam (R-3.6/in)', 3.6],
  eps: ['EPS foam board (R-3.85/in)', 3.85],
  xps: ['XPS foam board (R-5/in)', 5],
  pir: ['Polyiso board, aged (R-5.5/in)', 5.5],
  closedCell: ['Closed-cell spray foam (R-6/in)', 6],
  custom: ['Custom material', 0],
} as const;
type Material = keyof typeof MATERIALS;
// ISO 6946 inside + outside surface resistance, m²·K/W.
const SURFACES = { none: 0, wall: 0.17, roof: 0.14, floor: 0.21 };

export default defineFormula({
  title: 'Insulation R-value',
  summary: 'Finds the R-value and U-value of an insulation layer, or the thickness for a target.',
  about:
    'R-value measures resistance to heat flow and grows in proportion to thickness. The US R-value is about 5.68 times the metric RSI value, and the U-value is its inverse. Presets are typical figures, so use the product’s data sheet when it matters. Add the R-value of existing layers, or enter a target to see how much insulation you need. Framing that bridges the insulation lowers real performance.',
  tags: [
    'r-value',
    'insulation',
    'u-value',
    'rsi',
    'thermal resistance',
    'attic insulation',
    'spray foam',
    'fiberglass',
    'u-factor',
    'how much insulation do i need',
  ],
  equation: 'R = thickness × R per unit thickness\nR (US) = RSI × 5.678\nU = 1 ÷ total R',
  sources: [
    {
      title: 'List of insulation materials, typical R-values',
      url: 'https://en.wikipedia.org/wiki/List_of_insulation_materials',
    },
    { title: 'ISO 6946, surface thermal resistances' },
  ],
  inputs: {
    units: unitsInput('mm, RSI', 'in, R'),
    material: f.choice({
      label: 'Insulation',
      default: 'fiberglass',
      options: Object.fromEntries(Object.entries(MATERIALS).map(([k, v]) => [k, v[0]])) as Record<
        Material,
        string
      >,
    }),
    thickness: dim('Thickness', 'mm', 'in', 0.1, 5000),
    custom: f.optional(
      f.number({
        label: 'Conductivity λ',
        unit: 'W/m·K',
        min: 0.004,
        max: 100,
        when: { material: 'custom' },
        follows: inUs({ label: 'R-value per inch', unit: 'R/in' }),
      }),
    ),
    existing: f.number({
      ...byUnits('RSI', 'R'),
      label: 'R-value of other layers',
      min: 0,
      max: 1000,
      default: 0,
    }),
    target: f.optional(
      f.number({
        ...byUnits('RSI', 'R'),
        label: 'Target total R-value',
        min: 0.01,
        max: 1000,
        help: 'Optional. Gives the thickness needed.',
      }),
    ),
    surface: f.choice({
      label: 'Surface air films',
      default: 'none',
      advanced: true,
      help: 'Include these for a whole-assembly U-value.',
      options: { none: 'Leave out', wall: 'Wall', roof: 'Roof or ceiling', floor: 'Floor' },
    }),
  },
  outputs: {
    result: f.text({ label: 'Total R-value' }),
    rUs: f.number({ label: 'US R-value', unit: 'ft²·°F·h/BTU', decimals: 1 }),
    rsi: f.number({ label: 'Metric RSI', unit: 'm²·K/W', decimals: 2 }),
    u: f.number({ label: 'U-value', unit: 'W/m²·K', decimals: 3 }),
    uUs: f.number({ label: 'US U-factor', unit: 'BTU/h·ft²·°F', decimals: 3 }),
    lambda: f.number({ label: 'Conductivity', unit: 'W/m·K', decimals: 3 }),
    neededMm: f.optional(f.number({ label: 'Thickness for target', unit: 'mm', decimals: 0 })),
    neededIn: f.optional(
      f.number({ label: 'Thickness for target in inches', unit: 'in', decimals: 1 }),
    ),
  },
  compute: (i) => {
    const s = scale(i.units);
    const toRsi = (v: number) => (s.us ? v / R_PER_RSI : v);
    let lambda = 0.0254 / (MATERIALS[i.material][1] / R_PER_RSI);
    if (i.material === 'custom') {
      check(i.custom !== null, 'Enter the custom material rating.', 'custom');
      lambda = s.us ? (0.0254 * R_PER_RSI) / i.custom : i.custom;
    }
    const base = toRsi(i.existing) + SURFACES[i.surface];
    const rsi = base + s.small(i.thickness) / lambda;
    const rUs = rsi * R_PER_RSI;
    const need = i.target === null ? null : Math.max(0, toRsi(i.target) - base) * lambda;
    return {
      result: s.us ? `R-${rUs.toFixed(1)}` : `RSI ${rsi.toFixed(2)}`,
      rUs,
      rsi,
      u: 1 / rsi,
      uUs: 1 / rUs,
      lambda,
      neededMm: need === null ? null : need * 1000,
      neededIn: need === null ? null : need / 0.0254,
    };
  },
  examples: [
    {
      title: '200 mm of mineral wool',
      inputs: { material: 'mineralWool', thickness: 200, target: 7 },
      outputs: { rUs: 26.7716535, rsi: 4.71476111, neededMm: 296.939753 },
    },
    {
      title: 'Attic top-up to R-49',
      inputs: { units: 'imperial', material: 'cellulose', thickness: 10, existing: 11, target: 49 },
      outputs: { rUs: 45, result: 'R-45.0', neededIn: 11.1764706 },
    },
    {
      title: 'Wall with custom insulation',
      inputs: { material: 'custom', custom: 0.04, thickness: 100, existing: 0.33, surface: 'wall' },
      outputs: { rsi: 3, u: 0.333333333 },
    },
    {
      title: 'Custom insulation rated per inch',
      inputs: { units: 'imperial', material: 'custom', custom: 5, thickness: 4 },
      outputs: { rUs: 20, uUs: 0.05 },
    },
  ],
  refusals: [{ inputs: { material: 'custom', thickness: 100 }, message: 'custom material' }],
});

import { defineFormula, f } from 'formulast';
import {
  inUs,
  KW_PER_HP,
  length,
  MM_PER_IN,
  measure,
  need,
  result,
  unitsField,
} from '../_shared/shop';

/** Typical specific cutting force in N/mm² at ordinary feeds with a sharp tool. */
const STOCK = {
  mild: ['Low-carbon steel (1018)', 1900],
  medium: ['Medium-carbon steel (1045)', 2200],
  alloy: ['Alloy steel (4140, 30 HRC)', 2700],
  stainless: ['Austenitic stainless (304)', 2500],
  iron: ['Gray cast iron', 1400],
  aluminum: ['Aluminum alloy', 700],
  brass: ['Free-machining brass', 800],
  titanium: ['Titanium Ti-6Al-4V', 1600],
} as const;
type Stock = keyof typeof STOCK | 'custom';

const IN3 = (MM_PER_IN / 10) ** 3; // cm³
/** N/mm² per hp per in³/min. */
const KC = (KW_PER_HP * 60000) / IN3;

export default defineFormula({
  title: 'Material removal rate',
  summary:
    'Works out the removal rate, spindle power, and cutting time for milling, turning, or drilling.',
  about:
    'Use this to compare roughing strategies or check that a cut fits the spindle. Power at the cut is the removal rate times a typical specific cutting force for a sharp tool at ordinary feeds; the motor figure adds drive losses, 20% by default. Worn edges, thin chips, and negative rake raise the power needed, often by a quarter or more, so leave margin or enter a value from your tool maker. Spindles deliver full power only above their base speed. Milling power is an average over the cut. Cutting time covers steady feed only, without approach, rapids, or tool changes.',
  tags: [
    'mrr',
    'metal removal rate',
    'spindle power',
    'cutting horsepower',
    'machining time',
    'specific cutting force',
    'milling',
    'turning',
    'how much power does a cut need',
  ],
  equation:
    'milling: Q = ap × ae × vf\nturning: Q = vc × ap × fn\ndrilling: Q = π × D² ÷ 4 × vf\nP (kW) = Q (cm³/min) × kc (N/mm²) ÷ 60,000\nP (hp) = Q (in³/min) × unit power\nmotor power = P ÷ efficiency\ntime = length ÷ vf',
  sources: [
    {
      title: 'Sandvik Coromant: Milling formulas and definitions',
      url: 'https://www.sandvik.coromant.com/en-us/knowledge/machining-formulas-definitions/milling-formulas-definitions',
    },
    {
      title: 'Sandvik Coromant: General turning formulas and definitions',
      url: 'https://www.sandvik.coromant.com/en-us/knowledge/machining-formulas-definitions/general-turning-formulas-definitions',
    },
    {
      title: 'HSM University: Depth of cut, material removal rate and power (typical kc values)',
      url: 'https://hsmuniversity.org/us/course/mach-140-cutting-tools-speeds-and-feeds/lesson-6-depth-of-cut-material-removal-rate-and-power',
    },
  ],
  inputs: {
    units: unitsField('Metric (mm, kW)', 'US (in, hp)'),
    operation: f.choice({
      label: 'Operation',
      default: 'milling',
      options: { milling: 'Milling', turning: 'Turning', drilling: 'Drilling' },
    }),
    depth: f.optional(
      length('Depth of cut', 0.01, 500, {
        when: { operation: ['milling', 'turning'] },
        help: 'Axial depth in milling, radial depth in turning.',
      }),
    ),
    width: f.optional(length('Width of cut', 0.01, 1000, { when: { operation: 'milling' } })),
    diameter: f.optional(
      length('Diameter', 0.1, 5000, {
        when: { operation: ['turning', 'drilling'] },
        help: 'Workpiece diameter in turning, drill diameter in drilling.',
      }),
    ),
    feed: f.optional(
      measure('Feed rate', ['mm/min', 'in/min', MM_PER_IN], 1, 100000, {
        when: { operation: ['milling', 'drilling'] },
      }),
    ),
    speed: f.optional(
      measure('Cutting speed', ['m/min', 'ft/min', 0.3048], 1, 5000, {
        when: { operation: 'turning' },
      }),
    ),
    feedRev: f.optional(
      measure('Feed per revolution', ['mm/rev', 'in/rev', MM_PER_IN], 0.005, 10, {
        when: { operation: 'turning' },
      }),
    ),
    material: f.choice<Stock>({
      label: 'Material',
      default: 'mild',
      options: {
        ...(Object.fromEntries(Object.entries(STOCK).map(([k, [n]]) => [k, n])) as Record<
          keyof typeof STOCK,
          string
        >),
        custom: 'Custom',
      },
    }),
    custom: f.optional(
      f.number({
        label: 'Specific cutting force kc',
        unit: 'N/mm²',
        min: 50,
        max: 10000,
        when: { material: 'custom' },
        follows: inUs({ label: 'Unit power at the cut', unit: 'hp/(in³/min)', min: 0.02, max: 5 }),
      }),
    ),
    cutLength: f.optional(
      length('Length of cut', 0.1, 1000000, { help: 'Total distance fed, over all passes.' }),
    ),
    efficiency: f.percent({
      label: 'Drive efficiency',
      min: 30,
      max: 100,
      default: 80,
      advanced: true,
    }),
  },
  outputs: {
    rate: result('Material removal rate', 'cm³/min', 'in³/min'),
    motor: result('Motor power needed', 'kW', 'hp', 2),
    power: result('Power at the cut', 'kW', 'hp', 2),
    kc: result('Specific cutting force used', 'N/mm²', 'hp/(in³/min)'),
    time: f.optional(f.number({ label: 'Cutting time', unit: 'min', decimals: 2 })),
  },
  compute: (i) => {
    const us = i.units === 'us';
    let q: number; // mm³/min or in³/min
    let vf: number;
    if (i.operation === 'milling') {
      vf = need(i.feed, 'feed', 'feed rate');
      q = need(i.depth, 'depth', 'depth of cut') * need(i.width, 'width', 'width of cut') * vf;
    } else if (i.operation === 'turning') {
      const ap = need(i.depth, 'depth', 'depth of cut');
      const d = need(i.diameter, 'diameter', 'workpiece diameter');
      const vc = need(i.speed, 'speed', 'cutting speed') * (us ? 12 : 1000);
      const fn = need(i.feedRev, 'feedRev', 'feed per revolution');
      q = vc * ap * fn;
      vf = (fn * vc) / (Math.PI * d);
    } else {
      vf = need(i.feed, 'feed', 'feed rate');
      q = ((Math.PI * need(i.diameter, 'diameter', 'drill diameter') ** 2) / 4) * vf;
    }
    const kc =
      i.material === 'custom'
        ? need(i.custom, 'custom', 'specific cutting force') * (us ? KC : 1)
        : STOCK[i.material][1];
    const cm3 = us ? q * IN3 : q / 1000;
    const kw = (cm3 * kc) / 60000;
    const power = us ? kw / KW_PER_HP : kw;
    return {
      rate: us ? q : cm3,
      motor: power / (i.efficiency / 100),
      power,
      kc: us ? kc / KC : kc,
      time: i.cutLength === null ? null : i.cutLength / vf,
    };
  },
  examples: [
    {
      title: 'Roughing mild steel with an end mill',
      inputs: { depth: 10, width: 4, feed: 1200, cutLength: 3000 },
      outputs: { rate: 48, power: 1.52, motor: 1.9, kc: 1900, time: 2.5 },
    },
    {
      title: 'Face milling aluminum in inches',
      inputs: { units: 'us', depth: 0.1, width: 2, feed: 100, material: 'aluminum', cutLength: 40 },
      outputs: { rate: 20, power: 5.127596788, motor: 6.409495986, kc: 0.2563798394, time: 0.4 },
    },
    {
      title: 'Turning 1045 bar',
      inputs: {
        operation: 'turning',
        depth: 2,
        diameter: 50,
        speed: 200,
        feedRev: 0.25,
        material: 'medium',
        cutLength: 150,
      },
      outputs: { rate: 100, power: 3.666666667, motor: 4.583333333, kc: 2200, time: 0.471238898 },
    },
    {
      title: 'Turning in inches',
      inputs: {
        units: 'us',
        operation: 'turning',
        depth: 0.1,
        diameter: 2,
        speed: 500,
        feedRev: 0.012,
        material: 'custom',
        custom: 1,
      },
      outputs: { rate: 7.2, power: 7.2, motor: 9 },
    },
    {
      title: 'Drilling a 12 mm hole in stainless',
      inputs: {
        operation: 'drilling',
        diameter: 12,
        feed: 150,
        material: 'stainless',
        cutLength: 30,
        efficiency: 75,
      },
      outputs: { rate: 16.96460033, power: 0.7068583471, motor: 0.9424777961, kc: 2500, time: 0.2 },
    },
    {
      title: 'Custom cutting force',
      inputs: { depth: 5, width: 5, feed: 800, material: 'custom', custom: 2000 },
      outputs: { rate: 20, power: 0.6666666667, motor: 0.8333333333, kc: 2000, time: null },
    },
  ],
  refusals: [{ inputs: { depth: 5, width: 5 }, message: 'feed rate' }],
});

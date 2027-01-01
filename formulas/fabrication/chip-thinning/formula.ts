import { check, defineFormula, degrees, f, radians } from 'formulast';
import { length, MM_PER_IN, measure, result, unitsField } from '../_shared/shop';

const FEED: [string, string, number] = ['mm/tooth', 'in/tooth', MM_PER_IN];

export default defineFormula({
  title: 'Chip thinning',
  summary:
    'Adjusts feed per tooth so a light radial milling cut keeps its intended chip thickness.',
  about:
    'When a side cut engages less than half the cutter diameter, the thickest part of the chip is thinner than the feed per tooth, and the edge can rub. Raising the feed by the factor here restores the target chip thickness. An entering angle below 90°, as on 45° face mills and high-feed cutters, thins the chip further. This is pure geometry for straight cutting edges on a straight path. It doesn’t cover round inserts or ball end mills, and inside corners raise engagement sharply. Some tool makers already build compensation into their feeds for light cuts, so check before applying it, and respect their maximum feed per tooth.',
  tags: [
    'radial chip thinning',
    'chip thickness',
    'chip load',
    'feed per tooth',
    'high efficiency milling',
    'stepover',
    'milling',
    'how to adjust feed for stepover',
  ],
  equation:
    'k = 2 × √(ae × (D − ae)) ÷ D  (k = 1 when ae ≥ D ÷ 2)\nfactor = 1 ÷ (k × sin κr)\nfz = hex × factor\nengagement = arccos(1 − 2 × ae ÷ D)',
  sources: [
    {
      title: 'Sandvik Coromant: Milling formulas and definitions',
      url: 'https://www.sandvik.coromant.com/en-us/knowledge/machining-formulas-definitions/milling-formulas-definitions',
    },
    {
      title: 'Sandvik Coromant: Entering angle and chip thickness in milling',
      url: 'https://www.sandvik.coromant.com/en-us/knowledge/milling/entering-angle-and-chip-thickness',
    },
  ],
  inputs: {
    units: unitsField(),
    diameter: length('Cutter diameter', 0.1, 1000, {
      help: 'For angled cutters, the effective diameter at the depth of cut.',
    }),
    width: length('Radial width of cut', 0.001, 1000),
    chip: measure('Target chip thickness', FEED, 0.001, 5, {
      help: 'The maximum chip thickness, or the chip load meant for a full-width cut.',
    }),
    entering: f.number({
      label: 'Entering angle',
      unit: '°',
      min: 5,
      max: 90,
      default: 90,
      help: '90° for square-shoulder end mills.',
    }),
    flutes: f.integer({ label: 'Flutes (teeth)', min: 1, max: 100, default: 4 }),
    rpm: f.optional(f.number({ label: 'Spindle speed', unit: 'rpm', min: 1, max: 500000 })),
  },
  outputs: {
    feed: result('Adjusted feed per tooth', 'mm/tooth', 'in/tooth', 4, 5),
    factor: f.number({ label: 'Feed multiplier', unit: '×', decimals: 3 }),
    tableFeed: f.optional(result('Adjusted table feed', 'mm/min', 'in/min', 1)),
    unadjusted: result('Chip thickness without adjustment', 'mm', 'in', 4, 5),
    immersion: f.percent({ label: 'Radial immersion', decimals: 1 }),
    engagement: f.number({ label: 'Engagement angle', unit: '°', decimals: 1 }),
  },
  compute: ({ diameter: d, width: ae, chip, entering, flutes, rpm }) => {
    check(ae <= d, 'The width of cut can’t exceed the cutter diameter.', 'width');
    const k = ae >= d / 2 ? 1 : (2 * Math.sqrt(ae * (d - ae))) / d;
    const share = k * (entering === 90 ? 1 : Math.sin(radians(entering)));
    const feed = chip / share;
    return {
      feed,
      factor: 1 / share,
      tableFeed: rpm === null ? null : feed * flutes * rpm,
      unadjusted: chip * share,
      immersion: (100 * ae) / d,
      engagement: degrees(Math.acos(Math.max(-1, 1 - (2 * ae) / d))),
    };
  },
  examples: [
    {
      title: '10% stepover on a 20 mm cutter',
      inputs: { diameter: 20, width: 2, chip: 0.1, flutes: 4, rpm: 3000 },
      outputs: {
        feed: 0.1666666667,
        factor: 1.666666667,
        tableFeed: 2000.0,
        engagement: 36.86989765,
        unadjusted: 0.06,
      },
    },
    {
      title: 'Half-inch end mill at 20%',
      inputs: { units: 'us', diameter: 0.5, width: 0.1, chip: 0.002, flutes: 3, rpm: 8000 },
      outputs: {
        feed: 0.0025,
        factor: 1.25,
        tableFeed: 60,
        engagement: 53.13010235,
        unadjusted: 0.0016,
      },
      tolerance: 1e-7,
    },
    {
      title: '45° face mill, wide cut',
      inputs: { diameter: 63, width: 40, chip: 0.1, entering: 45 },
      outputs: {
        feed: 0.1414213562,
        factor: Math.SQRT2,
        tableFeed: null,
        engagement: 105.6548217,
        unadjusted: 0.07071067812,
      },
    },
    {
      title: '45° cutter in a light side cut',
      inputs: { diameter: 50, width: 5, chip: 0.15, entering: 45 },
      outputs: {
        feed: 0.3535533906,
        factor: 2.357022604,
        tableFeed: null,
        engagement: 36.86989765,
        unadjusted: 0.06363961031,
      },
    },
  ],
  refusals: [{ inputs: { diameter: 10, width: 12, chip: 0.05 }, message: 'exceed' }],
});

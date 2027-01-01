import { check, defineFormula, f } from 'formulast';
import { choices, need } from '../_shared/common';
import { along, SHAPES, STONES } from './data';

const EVEN = ['round', 'squareEmerald', 'squarePrincess', 'squareCab'];
const mm = (label: string, help: string) =>
  f.number({ label, unit: 'mm', min: 0.5, max: 150, help });

export default defineFormula({
  title: 'Gemstone weight',
  summary: 'Estimates the carat weight of a gemstone from its measurements, shape, and type.',
  about:
    'Use this for a mounted stone that cannot go on a scale. Colored stones use shape factors Carmona derived from thousands of measured stones, published in Gems & Gemology and tabulated by GCAL. Diamonds are cut differently and use their own factors, interpolated by length-to-width ratio. The factors assume an average, well-cut stone. Adjust for a thick girdle or bulging pavilion (add) or a shallow or peaked profile (subtract). Specific gravity varies within some species, notably garnet, tourmaline, opal, and turquoise. An error of a few percent can still change a stone’s value noticeably.',
  tags: [
    'carat weight',
    'carat estimate',
    'mounted stone',
    'jewelry',
    'diamond weight',
    'sapphire',
    'specific gravity',
    'mm to carat',
    'how many carats is my stone',
  ],
  equation:
    'carats = length × width × depth × specific gravity × shape factor × (1 + correction)\ndiamond carats = length × width × depth × diamond factor × (1 + correction)',
  sources: [
    {
      title:
        'C. I. Carmona, Estimating Weights of Mounted Colored Gemstones, Gems & Gemology 34(3), 1998',
      url: 'https://www.gia.edu/dam/migrated-assets/_assets/74ab81ad1e6ca5c3-Estimating-Weights-of-Mounted-Colored-Stones.pdf',
    },
    {
      title: 'GCAL, Palmieri’s Market Monitor: weight estimation formulas and shape factors',
      url: 'https://www.gcalmarketmonitor.com/weight-estimation-formula.html',
    },
    {
      title: 'GIA Gem Encyclopedia, specific gravity of each gem',
      url: 'https://www.gia.edu/gem-encyclopedia',
    },
  ],
  caution:
    'This is an estimate from measurements. Weigh the loose stone before buying, selling, or insuring it.',
  inputs: {
    stone: f.choice({ label: 'Stone', options: choices(STONES, 'Other (enter specific gravity)') }),
    gravity: f.optional(
      f.number({ label: 'Specific gravity', min: 1, max: 10, when: { stone: 'custom' } }),
    ),
    shape: f.choice({
      label: 'Shape',
      default: 'round',
      options: choices(SHAPES, 'Other (enter shape factor)'),
    }),
    factor: f.optional(
      f.number({
        label: 'Shape factor',
        min: 0.0005,
        max: 0.005,
        when: { shape: 'custom' },
        help: 'Multiplied by specific gravity. Most faceted shapes fall between 0.0018 and 0.003.',
      }),
    ),
    length: mm('Length', 'For a round stone, enter the diameter here and for width.'),
    width: mm('Width', 'Measured across the girdle.'),
    depth: mm('Depth', 'From the top of the stone to its lowest point.'),
    correction: f.percent({
      label: 'Profile correction',
      min: -30,
      max: 50,
      default: 0,
      help: 'For example +10 for a thick girdle or deep, bulging pavilion, or −10 for a very shallow stone.',
    }),
  },
  outputs: {
    carats: f.number({ label: 'Estimated weight', unit: 'ct' }),
    grams: f.number({ label: 'Estimated weight in grams', unit: 'g' }),
    ratio: f.number({ label: 'Length-to-width ratio', decimals: 2 }),
    depthShare: f.percent({ label: 'Depth as share of width', decimals: 1 }),
    gravityUsed: f.number({ label: 'Specific gravity used', decimals: 2 }),
    factorUsed: f.number({ label: 'Shape factor used', decimals: 5 }),
    method: f.text({ label: 'Method' }),
  },
  compute: (i) => {
    const sg =
      i.stone === 'custom' ? need(i.gravity, 'gravity', 'specific gravity') : STONES[i.stone][1];
    // Hearts and some other cuts are measured either way round, so order the sides.
    const long = Math.max(i.length, i.width);
    const short = Math.min(i.length, i.width);
    const ratio = long / short;
    check(
      !EVEN.includes(i.shape) || ratio <= 1.1 + 1e-9,
      'Length and width differ by more than 10%. Choose an oval or rectangular shape.',
      'shape',
    );
    const box = long * short * i.depth * (1 + i.correction / 100);
    let factor: number;
    let carats: number;
    let method: string;
    if (i.shape === 'custom') {
      factor = need(i.factor, 'factor', 'shape factor');
      carats = box * sg * factor;
      method = 'Your shape factor × specific gravity';
    } else if (i.stone === 'diamond') {
      const [name, , curve] = SHAPES[i.shape];
      check(
        curve !== null,
        `There is no published diamond factor for “${name}”. Choose another shape or enter a custom shape factor.`,
        'shape',
      );
      factor = along(curve, ratio);
      carats = box * factor;
      method = 'Diamond formula (factor includes specific gravity)';
    } else {
      factor = SHAPES[i.shape][1] as number;
      carats = box * sg * factor;
      method = 'Colored stone formula × specific gravity';
    }
    return {
      carats,
      grams: carats / 5,
      ratio,
      depthShare: (i.depth / short) * 100,
      gravityUsed: sg,
      factorUsed: factor,
      method,
    };
  },
  examples: [
    {
      title: '8 × 6 mm oval sapphire',
      inputs: { stone: 'sapphire', shape: 'oval', length: 8, width: 6, depth: 4 },
      outputs: { carats: 1.6128, grams: 0.32256, factorUsed: 0.0021 },
    },
    {
      title: 'Deep emerald (Carmona example 1)',
      inputs: {
        stone: 'emerald',
        shape: 'emerald',
        length: 10.25,
        width: 8.85,
        depth: 6.88,
        correction: 10,
      },
      outputs: { carats: 5.04 },
      tolerance: 0.01,
    },
    {
      title: 'Shallow pear sapphire (Carmona example 2)',
      inputs: {
        stone: 'sapphire',
        shape: 'pear',
        length: 10.63,
        width: 8.22,
        depth: 4.3,
        correction: -10,
      },
      outputs: { carats: 2.7 },
      tolerance: 0.01,
    },
    {
      title: 'Ruby cabochon (Carmona example 3)',
      inputs: {
        stone: 'ruby',
        shape: 'cabochon',
        length: 10.02,
        width: 7.59,
        depth: 5.65,
        correction: -10,
      },
      outputs: { carats: 4.18 },
      tolerance: 0.01,
    },
    {
      title: '6.5 mm round diamond',
      inputs: { stone: 'diamond', length: 6.5, width: 6.5, depth: 4 },
      outputs: { carats: 1.0309, factorUsed: 0.0061 },
    },
    {
      title: '7 × 5 mm emerald-cut diamond',
      inputs: { stone: 'diamond', shape: 'emerald', length: 7, width: 5, depth: 3.2 },
      outputs: { carats: 1.00352, factorUsed: 0.00896 },
    },
    {
      title: 'Custom stone and shape',
      inputs: {
        stone: 'custom',
        gravity: 3,
        shape: 'custom',
        factor: 0.0025,
        length: 12,
        width: 10,
        depth: 5,
      },
      outputs: { carats: 4.5 },
    },
  ],
  refusals: [
    { inputs: { stone: 'custom', length: 6, width: 6, depth: 4 }, message: 'specific gravity' },
    {
      inputs: { stone: 'diamond', shape: 'cabochon', length: 6, width: 6, depth: 4 },
      message: 'no published diamond factor',
    },
  ],
});

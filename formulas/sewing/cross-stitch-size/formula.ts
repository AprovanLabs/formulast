import { defineFormula, f } from 'formulast';
import { CM_PER_IN, sizeText, system, unitsInput, upTo } from '../_shared/units';

const u = system();

const COMMON: [number, number, string][] = [
  [11, 1, '11-count Aida'],
  [14, 1, '14-count Aida'],
  [16, 1, '16-count Aida'],
  [18, 1, '18-count Aida'],
  [25, 2, '25-count evenweave over 2'],
  [28, 2, '28-count linen over 2'],
  [32, 2, '32-count linen over 2'],
  [36, 2, '36-count linen over 2'],
  [40, 2, '40-count linen over 2'],
];

export default defineFormula({
  title: 'Cross stitch size',
  summary: 'Finds the finished size of a cross stitch design and how much fabric to cut for it.',
  about:
    'Fabric count is the number of squares or threads in one inch, even where fabric is sold in centimeters. Aida takes one stitch per square. Linen and evenweave usually take one stitch over two threads, which halves the count, so 28-count over two matches 14-count Aida. The fabric to cut adds a margin on every side and rounds up to the next quarter inch or half centimeter. About 3 in (7.5 cm) per side is usual for framing. The table compares the same design on other common fabrics.',
  tags: [
    'cross stitch',
    'aida',
    'evenweave',
    'linen count',
    'needlework',
    'embroidery',
    'how big will my cross stitch be',
  ],
  equation:
    'stitches per inch = fabric count ÷ threads per stitch\ndesign size in inches = stitches ÷ stitches per inch\nfabric to cut = design size + 2 × margin',
  sources: [
    {
      title: 'Hoop and Floss, Cross Stitch Calculator',
      url: 'https://hoopandfloss.com/tools/cross-stitch-calculator',
    },
  ],
  inputs: {
    units: unitsInput('imperial', 'in', 'cm'),
    across: f.integer({ label: 'Stitches across', min: 1, max: 5000 }),
    down: f.integer({ label: 'Stitches down', min: 1, max: 5000 }),
    count: f.number({
      label: 'Fabric count',
      unit: 'per in',
      min: 5,
      max: 60,
      default: 14,
      help: 'Squares or threads per inch, as printed on the fabric.',
    }),
    over: f.choice({
      label: 'Each stitch covers',
      default: 'one',
      options: { one: 'One square or thread (Aida)', two: 'Two threads (linen, evenweave)' },
    }),
    margin: u.len('Margin on each side', [0, 20, 3], [0, 50, 7.5]),
  },
  outputs: {
    design: f.text({ label: 'Finished design size' }),
    cut: f.text({ label: 'Fabric to cut' }),
    designWidth: u.lenOut('Design width'),
    designHeight: u.lenOut('Design height'),
    cutWidth: u.lenOut('Cut width'),
    cutHeight: u.lenOut('Cut height'),
    perInch: f.number({ label: 'Stitches per inch' }),
    stitchSize: f.number({ label: 'Size of one stitch', unit: 'mm' }),
    stitches: f.integer({ label: 'Stitches if fully covered' }),
    compare: f.table({
      label: 'Same design on other fabrics',
      columns: {
        fabric: f.text({ label: 'Fabric' }),
        design: f.text({ label: 'Design' }),
        cut: f.text({ label: 'Fabric to cut' }),
      },
    }),
  },
  compute: ({ units, across, down, count, over, margin }) => {
    const k = units === 'imperial' ? 1 : CM_PER_IN;
    const step = units === 'imperial' ? 0.25 : 0.5;
    const size = (spi: number) => {
      const width = (across / spi) * k;
      const height = (down / spi) * k;
      return {
        width,
        height,
        cutW: upTo(width + 2 * margin, step),
        cutH: upTo(height + 2 * margin, step),
      };
    };
    const perInch = count / (over === 'two' ? 2 : 1);
    const s = size(perInch);
    return {
      design: sizeText(s.width, s.height, units),
      cut: sizeText(s.cutW, s.cutH, units),
      designWidth: s.width,
      designHeight: s.height,
      cutWidth: s.cutW,
      cutHeight: s.cutH,
      perInch,
      stitchSize: 25.4 / perInch,
      stitches: across * down,
      compare: COMMON.map(([c, o, fabric]) => {
        const t = size(c / o);
        return {
          fabric,
          design: sizeText(t.width, t.height, units),
          cut: sizeText(t.cutW, t.cutH, units),
        };
      }),
    };
  },
  examples: [
    {
      title: 'Sampler on 14-count Aida',
      inputs: { across: 140, down: 196, count: 14 },
      outputs: {
        designWidth: 10.0,
        designHeight: 14.0,
        cutWidth: 16.0,
        cutHeight: 20.0,
        perInch: 14.0,
        stitches: 27440,
      },
    },
    {
      title: '32-count linen over two',
      inputs: { across: 200, down: 150, count: 32, over: 'two' },
      outputs: {
        designWidth: 12.5,
        designHeight: 9.375,
        cutWidth: 18.5,
        cutHeight: 15.5,
        perInch: 16.0,
        stitches: 30000,
      },
    },
    {
      title: 'Bookmark on 18-count in centimeters',
      inputs: { units: 'metric', across: 30, down: 110, count: 18, margin: 4 },
      outputs: {
        designWidth: 4.233333333333333,
        designHeight: 15.522222222222222,
        cutWidth: 12.5,
        cutHeight: 24.0,
        perInch: 18.0,
        stitches: 3300,
      },
    },
  ],
});

import { check, defineFormula, f, round } from 'formulast';

const shape = (label: string, def: 'round' | 'square' | 'rect') =>
  f.choice({
    label,
    default: def,
    options: { round: 'Round', square: 'Square', rect: 'Rectangular' },
  });

function area(s: string, a: number, b: number | null, field: string) {
  if (s === 'round') return (Math.PI * a * a) / 4;
  if (s === 'square') return a * a;
  check(b !== null, 'Enter the second side of the rectangular pan.', field);
  return a * b;
}

const size = (pan: string, by: string) =>
  f.number({
    label: `${pan} diameter`,
    min: 1,
    max: 200,
    follows: { [by]: { square: { label: `${pan} side` }, rect: { label: `${pan} length` } } },
  });

const side = (pan: string, by: string) =>
  f.optional(f.number({ label: `${pan} width`, min: 1, max: 200, when: { [by]: 'rect' } }));

export default defineFormula({
  title: 'Pan size conversion',
  summary: 'Scales a baking recipe to fit a pan of a different size or shape.',
  about:
    'Compares the base area of two pans so the batter sits at the same depth in the new one. Multiply every ingredient by the result. When the areas are close, baking time stays about the same. Giving both depths compares full capacity instead, which suits deep dishes and loaf pans. Measure across the inside top edge. The same units must be used for every measurement.',
  tags: [
    'cake pan',
    'baking tin',
    'pan conversion',
    'baking',
    'recipe scaling',
    'cake',
    'tin size',
    'how to adjust for another pan',
  ],
  equation: 'scale = new pan area ÷ original pan area\nround area = π × (diameter ÷ 2)²',
  inputs: {
    fromShape: shape('Recipe pan shape', 'round'),
    fromSize: size('Recipe pan', 'fromShape'),
    fromOther: side('Recipe pan', 'fromShape'),
    toShape: shape('Your pan shape', 'round'),
    toSize: size('Your pan', 'toShape'),
    toOther: side('Your pan', 'toShape'),
    fromDepth: f.optional(
      f.number({
        label: 'Recipe pan depth',
        min: 0.5,
        max: 50,
        advanced: true,
        help: 'Fill in both depths to compare volume.',
      }),
    ),
    toDepth: f.optional(f.number({ label: 'Your pan depth', min: 0.5, max: 50, advanced: true })),
  },
  outputs: {
    scale: f.number({ label: 'Multiply the recipe by', unit: '×', decimals: 2 }),
    change: f.text({ label: 'In other words' }),
    fromArea: f.number({ label: 'Recipe pan area', decimals: 1 }),
    toArea: f.number({ label: 'Your pan area', decimals: 1 }),
    compared: f.text({ label: 'Compared by' }),
  },
  compute: (i) => {
    const fromArea = area(i.fromShape, i.fromSize, i.fromOther, 'fromOther');
    const toArea = area(i.toShape, i.toSize, i.toOther, 'toOther');
    check(
      (i.fromDepth === null) === (i.toDepth === null),
      'Enter both depths, or leave both blank.',
      i.fromDepth === null ? 'fromDepth' : 'toDepth',
    );
    const volume = i.fromDepth !== null && i.toDepth !== null;
    const scale = volume ? (toArea * i.toDepth!) / (fromArea * i.fromDepth!) : toArea / fromArea;
    const pct = round(Math.abs(scale - 1) * 100);
    return {
      scale,
      change:
        pct === 0
          ? 'Use the recipe as written'
          : `${pct}% ${scale > 1 ? 'more' : 'less'} of each ingredient`,
      fromArea,
      toArea,
      compared: volume ? 'Volume' : 'Base area',
    };
  },
  examples: [
    {
      title: '8-inch to 9-inch round',
      inputs: { fromSize: 8, toSize: 9 },
      outputs: {
        scale: 1.265625,
        fromArea: 50.265,
        toArea: 63.617,
        change: '27% more of each ingredient',
      },
      tolerance: 0.001,
    },
    {
      title: '9-inch round to 9×13',
      inputs: { fromSize: 9, toShape: 'rect', toSize: 13, toOther: 9 },
      outputs: { scale: 1.8391, toArea: 117 },
      tolerance: 0.001,
    },
    {
      title: 'Square pans by volume',
      inputs: {
        fromShape: 'square',
        fromSize: 20,
        fromDepth: 5,
        toShape: 'square',
        toSize: 25,
        toDepth: 4,
      },
      outputs: { scale: 1.25, compared: 'Volume' },
    },
    {
      title: '9×13 to an 8-inch square',
      inputs: { fromShape: 'rect', fromSize: 13, fromOther: 9, toShape: 'square', toSize: 8 },
      outputs: { fromArea: 117, scale: 0.547009 },
    },
  ],
  refusals: [{ inputs: { fromShape: 'rect', fromSize: 9, toSize: 9 }, message: 'second side' }],
});

import { check, defineFormula, f } from 'formulast';
import { need, unitSystem } from '../_shared/common';

const u = unitSystem('imperial', { imperial: 'in', metric: 'cm' });
const L = { imperial: 'in', metric: 'cm' };
const len = (label: string, mode: string, help?: string) =>
  u.maybe(
    label,
    { imperial: ['in', 0.1, 200], metric: ['cm', 0.25, 500] },
    { when: { mode }, help },
  );

export default defineFormula({
  title: 'Clay shrinkage',
  summary:
    'Finds the wet size for a fired size, the fired size from a wet one, or shrinkage from a test tile.',
  about:
    'Shrinkage is the share of the wet length that clay loses by the final firing. Because it is measured against the wet size, divide the fired size by what remains instead of adding the percentage on. Use the total wet-to-fired figure from your supplier, or measure marks on a test tile fired with your work. Drying and firing shrinkage do not simply add, since firing shrinkage is measured against the dry length. The result assumes even shrinkage in every direction. Moisture, forming method, and firing temperature all shift it.',
  tags: [
    'pottery',
    'ceramics',
    'shrinkage rate',
    'test tile',
    'stoneware',
    'porcelain',
    'kiln',
    'how much does clay shrink',
  ],
  equation:
    'shrinkage = (wet − fired) ÷ wet\nwet size = fired size ÷ (1 − shrinkage)\nfired size = wet size × (1 − shrinkage)\nfiring shrinkage = (dry − fired) ÷ dry\nvolume shrinkage = 1 − (1 − shrinkage)³',
  sources: [
    {
      title: 'Gabarits, Clay shrinkage rates: how much does clay shrink?',
      url: 'https://www.gabarits-ceramique.com/en/resources/clay-shrinkage-rate',
    },
    {
      title: 'Digitalfire, Drying Shrinkage',
      url: 'https://digitalfire.com/glossary/drying+shrinkage',
    },
    {
      title: 'UNIDO, Calculations in Ceramics',
      url: 'https://downloads.unido.org/ot/48/07/4807114/10001-15000_12873.pdf',
    },
  ],
  inputs: {
    units: u.input,
    mode: f.choice({
      label: 'Find',
      default: 'wet',
      options: {
        wet: 'Wet size to make',
        fired: 'Size after firing',
        tile: 'Shrinkage from a test tile',
      },
    }),
    target: len('Fired size wanted', 'wet'),
    made: len('Wet size made', 'fired'),
    rate: f.optional(
      f.percent({
        label: 'Total shrinkage',
        min: 0,
        max: 40,
        when: { mode: ['wet', 'fired'] },
        help: 'Wet to fired, from the clay’s data sheet or your own test.',
      }),
    ),
    tileWet: len(
      'Tile marks when wet',
      'tile',
      'Distance between two marks pressed into wet clay.',
    ),
    tileFired: len('Tile marks after firing', 'tile'),
    tileDry: len('Tile marks when dry', 'tile', 'Optional. Splits drying from firing shrinkage.'),
  },
  outputs: {
    wetSize: u.maybeOut('Wet size', L),
    firedSize: u.maybeOut('Fired size', L),
    shrinkage: f.percent({ label: 'Total shrinkage' }),
    drying: f.optional(f.percent({ label: 'Drying shrinkage' })),
    firing: f.optional(f.percent({ label: 'Firing shrinkage', help: 'Share of the dry length.' })),
    change: u.maybeOut('Length lost', L),
    enlarge: f.number({
      label: 'Enlargement factor',
      unit: '×',
      decimals: 3,
      help: 'Multiply a fired size or template by this to get the wet size.',
    }),
    volume: f.percent({ label: 'Volume lost', decimals: 1 }),
  },
  headline: { mode: { wet: 'wetSize', fired: 'firedSize', tile: 'shrinkage' } },
  compute: (i) => {
    let s: number;
    let wet: number | null = null;
    let fired: number | null = null;
    let drying: number | null = null;
    let firing: number | null = null;
    if (i.mode === 'tile') {
      const a = need(i.tileWet, 'tileWet', 'distance between the marks when wet');
      const b = need(i.tileFired, 'tileFired', 'distance between the marks after firing');
      check(b <= a, 'The fired distance should not be longer than the wet one.', 'tileFired');
      s = (a - b) / a;
      if (i.tileDry !== null) {
        check(
          i.tileDry <= a && i.tileDry >= b,
          'The dry distance should fall between the wet and fired distances.',
          'tileDry',
        );
        drying = ((a - i.tileDry) / a) * 100;
        firing = ((i.tileDry - b) / i.tileDry) * 100;
      }
    } else {
      s = need(i.rate, 'rate', 'total shrinkage of the clay') / 100;
      if (i.mode === 'wet') {
        fired = need(i.target, 'target', 'fired size you want');
        wet = fired / (1 - s);
      } else {
        wet = need(i.made, 'made', 'wet size');
        fired = wet * (1 - s);
      }
    }
    return {
      wetSize: wet,
      firedSize: fired,
      shrinkage: s * 100,
      drying,
      firing,
      change: wet !== null && fired !== null ? wet - fired : null,
      enlarge: 1 / (1 - s),
      volume: (1 - (1 - s) ** 3) * 100,
    };
  },
  examples: [
    {
      title: '4 in mug in 12% stoneware',
      inputs: { target: 4, rate: 12 },
      outputs: { wetSize: 4.545455, enlarge: 1.136364, volume: 31.8528 },
      tolerance: 0.00001,
    },
    {
      title: '25 cm platter in metric',
      inputs: { units: 'metric', target: 25, rate: 12 },
      outputs: { wetSize: 28.409091 },
      tolerance: 0.00001,
    },
    {
      title: 'Bowl thrown 6 in tall',
      inputs: { mode: 'fired', made: 6, rate: 10 },
      outputs: { firedSize: 5.4, change: 0.6, volume: 27.1 },
    },
    {
      title: 'Vase thrown 20 cm tall',
      inputs: { units: 'metric', mode: 'fired', made: 20, rate: 10 },
      outputs: { firedSize: 18, change: 2 },
    },
    {
      title: '10 cm test tile',
      inputs: { units: 'metric', mode: 'tile', tileWet: 10, tileDry: 9.4, tileFired: 8.8 },
      outputs: { shrinkage: 12, drying: 6, firing: 6.382979 },
      tolerance: 0.00001,
    },
    {
      title: '4 in test tile',
      inputs: { mode: 'tile', tileWet: 4, tileFired: 3.5 },
      outputs: { shrinkage: 12.5, drying: null },
    },
  ],
  refusals: [
    { inputs: { target: 4 }, message: 'total shrinkage' },
    { inputs: { mode: 'tile', tileWet: 4, tileFired: 4.5 }, message: 'longer than the wet' },
  ],
});

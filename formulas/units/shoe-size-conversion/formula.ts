import { defineFormula, f } from 'formulast';
import { allUnits, everyUnit, unitInputs, unitOutputs } from '../_shared/convert';

const BARLEY = 2.54 / 3;
// [name, symbol, cm per size, offset added to reach foot length, typical range]
const UNITS = {
  usMen: ['US men', 'US M', BARLEY, 22, [4, 18]],
  eu: ['European', 'EU', 2 / 3, -2, [15, 52]],
  uk: ['UK adult', 'UK', BARLEY, 23, [1, 17]],
  usWomen: ['US women', 'US W', BARLEY, 21, [4, 15]],
  usWomenCommon: ['US women, common scale', 'US W+', BARLEY, 20.5, [4, 15]],
  cm: ['Foot length or Japan size', 'cm', 1, 0, [8, 36]],
  inch: ['Foot length in inches', 'in', 2.54, 0, [3, 14]],
  mondo: ['Mondopoint', 'mm', 0.1, 0, [80, 360]],
  usChild: ['US little kids', 'US C', BARLEY, 9.75, [0, 13.5]],
  usYouth: ['US big kids', 'US Y', BARLEY, 22.75, [1, 7]],
  ukChild: ['UK child', 'UK C', BARLEY, 10, [0, 13.5]],
} as const;
type U = keyof typeof UNITS;

const toCm = (u: U, v: number) => (v + UNITS[u][3]) * UNITS[u][2];
const fromCm = (u: U, cm: number) => cm / UNITS[u][2] - UNITS[u][3];

export default defineFormula({
  title: 'Shoe size conversion',
  summary: 'Converts approximate shoe sizes among US, UK, European, and foot-length scales.',
  about:
    'Each scale is tied to foot length, which lets one translate into another. US and UK sizes step by a third of an inch and European sizes by two thirds of a centimeter, with two sizes of allowance between foot and shoe. Japanese and Mondopoint sizes state the foot length itself. US women’s sizes run one above men’s on the standard scale and 1.5 above on the common scale many athletic brands use. US children’s sizes here sit a quarter size above UK sizes, while many brands use a half or full size. Results are exact conversions; buy the nearest half size and check the maker’s chart.',
  tags: [
    'shoe size',
    'us to eu shoe size',
    'eu to us shoe size',
    'uk shoe size',
    'shoe size chart',
    'kids shoe size',
    'foot length',
    'mondopoint',
    'what is my shoe size in eu',
    'cm to shoe size',
  ],
  equation:
    'L = foot length\nUS men ≈ 3 × L (in) − 22\nUS women ≈ 3 × L (in) − 21 (common scale − 20.5)\nUK adult ≈ 3 × L (in) − 23\nEU ≈ 1.5 × L (cm) + 2\nUS little kids ≈ 3 × L (in) − 9.75; big kids ≈ 3 × L (in) − 22.75\nUK child ≈ 3 × L (in) − 10',
  sources: [
    {
      title: 'Shoe size: customary US, UK, and Paris point formulas (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Shoe_size',
    },
  ],
  inputs: unitInputs<U>(UNITS, 'Size', -50, 1000),
  outputs: {
    ...unitOutputs,
    nearest: f.number({ label: 'Nearest size' }),
    note: f.optional(f.text({ label: 'Note' })),
    all: allUnits,
  },
  compute: ({ value, from, to }) => {
    const cm = toCm(from, value);
    const into = (u: U) => (u === from ? value : fromCm(u, cm));
    const result = into(to);
    const step = to === 'mondo' ? 5 : to === 'inch' ? 0.1 : 0.5;
    const outside = (u: U, v: number) => v < UNITS[u][4][0] - 0.25 || v > UNITS[u][4][1] + 0.25;
    const odd = outside(from, value) ? from : outside(to, result) ? to : null;
    return {
      result,
      unit: UNITS[to][1],
      nearest: Math.round(result / step + 1e-9) * step,
      note: odd
        ? `Outside the usual ${UNITS[odd][0]} range of ${UNITS[odd][4][0]} to ${UNITS[odd][4][1]}.`
        : null,
      all: everyUnit<U>(UNITS, into),
    };
  },
  examples: [
    {
      title: 'US men’s 10 to EU',
      inputs: { value: 10, from: 'usMen', to: 'eu' },
      outputs: { result: 42.64, nearest: 42.5 },
    },
    {
      title: 'US women’s 8 to UK',
      inputs: { value: 8, from: 'usWomen', to: 'uk' },
      outputs: { result: 6, nearest: 6 },
    },
    {
      title: 'EU 42 to US men’s',
      inputs: { value: 42, from: 'eu', to: 'usMen' },
      outputs: { result: 9.496062992, nearest: 9.5 },
    },
    {
      title: 'A 25.4 cm foot in US women’s',
      inputs: { value: 25.4, from: 'cm', to: 'usWomen' },
      outputs: { result: 9 },
    },
    {
      title: 'US men’s to the common women’s scale',
      inputs: { value: 7, from: 'usMen', to: 'usWomenCommon' },
      outputs: { result: 8.5 },
    },
    {
      title: 'UK 8 as foot length',
      inputs: { value: 8, from: 'uk', to: 'inch' },
      outputs: { result: 10.33333333 },
    },
    {
      title: 'Mondopoint 270 to EU',
      inputs: { value: 270, from: 'mondo', to: 'eu' },
      outputs: { result: 42.5 },
    },
    {
      title: 'Little kids’ US 10 to EU',
      inputs: { value: 10, from: 'usChild', to: 'eu' },
      outputs: { result: 27.0825, nearest: 27 },
    },
    {
      title: 'Big kids’ US 1 to UK child',
      inputs: { value: 1, from: 'usYouth', to: 'ukChild' },
      outputs: { result: 13.75 },
    },
  ],
});

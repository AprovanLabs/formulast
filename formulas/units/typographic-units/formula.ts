import { defineFormula, f } from 'formulast';
import { allUnits, everyUnit, unitInputs, unitOutputs } from '../_shared/convert';

const UNITS = {
  px: ['Pixels', 'px'],
  rem: ['Root ems', 'rem'],
  em: ['Ems', 'em'],
  pt: ['Points', 'pt'],
  pc: ['Picas', 'pc'],
  in: ['Inches', 'in'],
  cm: ['Centimeters', 'cm'],
  mm: ['Millimeters', 'mm'],
} as const;
type U = keyof typeof UNITS;

export default defineFormula({
  title: 'Typographic unit converter',
  summary:
    'Converts type and layout sizes between pixels, rem, em, points, picas, and millimeters.',
  about:
    'Uses the CSS definitions: 96 pixels, 72 points, or 6 picas to the inch. A rem follows the root font size of the page, usually 16 px, and an em follows the font size of the surrounding element. These are reference pixels, so a high-density screen draws each one with several physical pixels.',
  tags: [
    'px to rem',
    'rem to px',
    'em',
    'points to pixels',
    'pt to px',
    'pica',
    'font size',
    'css units',
    'typography',
    'how many pixels in a rem',
  ],
  equation:
    '1 in = 96 px = 72 pt = 6 pc = 25.4 mm\nrem = px ÷ root font size\nem = px ÷ parent font size',
  sources: [
    {
      title: 'W3C, CSS Values and Units Module Level 4',
      url: 'https://www.w3.org/TR/css-values-4/#absolute-lengths',
    },
  ],
  inputs: {
    ...unitInputs<U>(UNITS, 'Size', -1e9, 1e9),
    rootSize: f.number({
      label: 'Root font size',
      unit: 'px',
      min: 1,
      max: 1000,
      default: 16,
      help: 'Sets the size of 1 rem.',
    }),
    parentSize: f.number({
      label: 'Parent font size',
      unit: 'px',
      min: 1,
      max: 1000,
      default: 16,
      help: 'Sets the size of 1 em.',
    }),
  },
  outputs: { ...unitOutputs, all: allUnits },
  compute: ({ value, from, to, rootSize, parentSize }) => {
    const px: Record<U, number> = {
      px: 1,
      rem: rootSize,
      em: parentSize,
      pt: 96 / 72,
      pc: 16,
      in: 96,
      cm: 96 / 2.54,
      mm: 96 / 25.4,
    };
    const into = (u: U) => (value * px[from]) / px[u];
    return { result: into(to), unit: UNITS[to][1], all: everyUnit<U>(UNITS, into) };
  },
  examples: [
    {
      title: 'Pixels to rem',
      inputs: { value: 24, from: 'px', to: 'rem' },
      outputs: { result: 1.5 },
    },
    {
      title: 'Points to pixels',
      inputs: { value: 12, from: 'pt', to: 'px' },
      outputs: { result: 16 },
    },
    {
      title: 'An inch in millimeters',
      inputs: { value: 1, from: 'in', to: 'mm' },
      outputs: { result: 25.4 },
    },
    {
      title: 'Picas to points',
      inputs: { value: 3, from: 'pc', to: 'pt' },
      outputs: { result: 36 },
    },
    {
      title: 'Em inside larger text',
      inputs: { value: 1.5, from: 'em', to: 'rem', parentSize: 20 },
      outputs: { result: 1.875 },
    },
  ],
});

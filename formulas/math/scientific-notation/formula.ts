import { defineFormula, f } from 'formulast';
import {
  magnitude,
  mantissa,
  parseDecimal,
  plain,
  roundTo,
  times10,
  toDec,
  trim,
} from '../_shared/decimal';

const PREFIXES = [
  'quetta',
  'ronna',
  'yotta',
  'zetta',
  'exa',
  'peta',
  'tera',
  'giga',
  'mega',
  'kilo',
  '',
  'milli',
  'micro',
  'nano',
  'pico',
  'femto',
  'atto',
  'zepto',
  'yocto',
  'ronto',
  'quecto',
];
const SYMBOLS = [
  'Q',
  'R',
  'Y',
  'Z',
  'E',
  'P',
  'T',
  'G',
  'M',
  'k',
  '',
  'm',
  'µ',
  'n',
  'p',
  'f',
  'a',
  'z',
  'y',
  'r',
  'q',
];

export default defineFormula({
  title: 'Scientific notation',
  summary: 'Converts a number between standard, scientific, engineering, and E notation.',
  about:
    'Type a number in any common form, such as 0.00052, 52,000, 5.2e-4, or 5.2 × 10^4. Scientific notation keeps one digit before the decimal point. Engineering notation uses exponents in multiples of three, which line up with SI prefixes like kilo and micro. The conversion works on the digits themselves, so nothing is lost to floating-point rounding. Set a number of significant figures to round the result.',
  tags: [
    'standard form',
    'e notation',
    'engineering notation',
    'exponent',
    'powers of ten',
    'si prefix',
    'order of magnitude',
    'how to write scientific notation',
  ],
  equation: 'x = m × 10ⁿ, with 1 ≤ |m| < 10',
  sources: [
    {
      title: 'BIPM, The International System of Units (SI Brochure), SI prefixes',
      url: 'https://www.bipm.org/en/measurement-units/si-prefixes',
    },
  ],
  inputs: {
    number: f.text({ label: 'Number', maxLength: 120 }),
    figures: f.optional(f.integer({ label: 'Round to significant figures', min: 1, max: 50 })),
  },
  outputs: {
    scientific: f.text({ label: 'Scientific notation' }),
    eNotation: f.text({ label: 'E notation' }),
    engineering: f.text({ label: 'Engineering notation' }),
    standard: f.text({ label: 'Standard form' }),
    prefix: f.optional(f.text({ label: 'With SI prefix' })),
    coefficient: f.number({ label: 'Coefficient' }),
    exponent: f.integer({ label: 'Exponent' }),
  },
  compute: ({ number, figures }) => {
    const raw = toDec(parseDecimal(number, 'number'));
    const d = figures === null ? trim(raw) : roundTo(raw, figures);
    const sci = mantissa(d);
    const eng = mantissa(d, 3);
    const i = (30 - eng.e) / 3;
    const known = eng.e !== 0 && i >= 0 && i < PREFIXES.length;
    return {
      scientific: times10(sci),
      eNotation: `${sci.m}e${sci.e}`,
      engineering: times10(eng),
      standard: plain(d),
      prefix: known ? `${eng.m} ${PREFIXES[i]} (${SYMBOLS[i]})` : null,
      coefficient: Number(sci.m),
      exponent: magnitude(d),
    };
  },
  examples: [
    {
      title: 'Speed of light in m/s',
      inputs: { number: '299,792,458' },
      outputs: {
        scientific: '2.99792458 × 10⁸',
        eNotation: '2.99792458e8',
        engineering: '299.792458 × 10⁶',
        prefix: '299.792458 mega (M)',
      },
    },
    {
      title: 'A small measurement',
      inputs: { number: '0.0000470' },
      outputs: {
        scientific: '4.7 × 10⁻⁵',
        engineering: '47 × 10⁻⁶',
        coefficient: 4.7,
        exponent: -5,
      },
    },
    {
      title: 'Back to standard form',
      inputs: { number: '-6.022 x 10^5' },
      outputs: { standard: '-602200', eNotation: '-6.022e5' },
    },
    {
      title: 'Rounding that carries over',
      inputs: { number: '999.96', figures: 3 },
      outputs: { scientific: '1.00 × 10³', standard: '1000' },
    },
  ],
  refusals: [{ inputs: { number: 'twelve' }, message: 'Enter a number' }],
});

import { defineFormula, f } from 'formulast';
import {
  type Dec,
  magnitude,
  mantissa,
  parseDecimal,
  plain,
  roundTo,
  times10,
  toDec,
} from '../_shared/decimal';

/** Writes zero with `keep` significant figures. */
const zero = (keep: number) => (keep === 1 ? '0' : `0.${'0'.repeat(keep - 1)}`);

export default defineFormula({
  title: 'Significant figures',
  summary:
    'Counts the significant figures in a measurement and rounds it to the precision you choose.',
  about:
    'Type the number exactly as recorded, since trailing zeros matter. Nonzero digits, zeros between them, and trailing zeros after a decimal point all count; leading zeros never do. Trailing zeros in a whole number like 1500 are ambiguous, so by default they don’t count unless you add a decimal point (1500.) or change the setting. Rounding goes half away from zero and works on the exact digits. When rounding leaves ambiguous trailing zeros, the scientific form shows the precision clearly.',
  tags: [
    'sig figs',
    'significant digits',
    'rounding',
    'precision',
    'round to significant figures',
    'measurement',
    'how many sig figs',
  ],
  equation: 'rounded = round(x ÷ 10ᵏ) × 10ᵏ, where k = ⌊log₁₀|x|⌋ − n + 1',
  inputs: {
    number: f.text({ label: 'Number as written', maxLength: 120 }),
    figures: f.integer({ label: 'Round to', unit: 'sig figs', min: 1, max: 50, default: 3 }),
    trailing: f.boolean({
      label: 'Count trailing zeros in whole numbers',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    rounded: f.text({ label: 'Rounded' }),
    count: f.integer({ label: 'Significant figures entered' }),
    scientific: f.text({ label: 'Rounded, scientific notation' }),
    ambiguous: f.boolean({ label: 'Trailing zeros are ambiguous' }),
    place: f.text({ label: 'Rounded to the place of' }),
  },
  compute: ({ number, figures, trailing }) => {
    const p = parseDecimal(number, 'number');
    const d = toDec(p);
    let count: number;
    let ambiguous = false;
    if (!d.digits) {
      // For zero, digits after the decimal point count; a bare 0 counts as one.
      count = p.frac.length || 1;
    } else {
      count = d.digits.length;
      if (!p.point && /0$/.test(p.whole)) {
        ambiguous = true;
        if (!trailing) count = d.digits.replace(/0+$/, '').length;
      }
    }
    if (!d.digits)
      return {
        rounded: zero(figures),
        count,
        scientific: times10({ m: zero(figures), e: 0 }),
        ambiguous,
        place: '—',
      };
    const r: Dec = roundTo(d, figures);
    let rounded = plain(r);
    // A trailing point marks the final zeros of a whole number as significant.
    if (r.exp === 0 && r.digits.endsWith('0')) rounded += '.';
    const place: Dec = { neg: false, digits: '1', exp: r.exp };
    return {
      rounded,
      count,
      scientific: times10(mantissa(r)),
      ambiguous,
      place: Math.abs(magnitude(place)) > 12 ? times10(mantissa(place)) : plain(place),
    };
  },
  examples: [
    {
      title: 'Rounding a measurement',
      inputs: { number: '0.0045672', figures: 3 },
      outputs: { count: 5, rounded: '0.00457', place: '0.00001' },
    },
    {
      title: 'Keeping a trailing zero',
      inputs: { number: '2.5996', figures: 4 },
      outputs: { count: 5, rounded: '2.600' },
    },
    {
      title: 'Ambiguous whole number',
      inputs: { number: '45000', figures: 3 },
      outputs: { count: 2, ambiguous: true, rounded: '45000', scientific: '4.50 × 10⁴' },
    },
    {
      title: 'Large number to two figures',
      inputs: { number: '186282', figures: 2 },
      outputs: { count: 6, rounded: '190000', place: '10000' },
    },
    {
      title: 'Carrying into a new digit',
      inputs: { number: '-9.97', figures: 2 },
      outputs: { rounded: '-10.', scientific: '-1.0 × 10¹' },
    },
  ],
});

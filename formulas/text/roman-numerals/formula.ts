import { check, defineFormula, f, refuse } from 'formulast';

const TABLE: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];
const VALUE: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

function parts(n: number) {
  const out: [number, string][] = [];
  for (const [v, s] of TABLE)
    while (n >= v) {
      out.push([v, s]);
      n -= v;
    }
  return out;
}
const write = (n: number) =>
  parts(n)
    .map((p) => p[1])
    .join('');

export default defineFormula({
  title: 'Roman numerals',
  summary: 'Converts numbers to Roman numerals and Roman numerals back to numbers.',
  about:
    'Type either a number from 1 to 3,999 or a Roman numeral, and the direction is worked out for you. Conversion follows the standard subtractive form, where 4 is IV and 9 is IX. Roman numerals have no zero and, without overlines, stop at 3,999. Nonstandard spellings such as IIII on clock faces are rejected with the standard spelling suggested.',
  tags: [
    'roman numerals',
    'roman',
    'numeral converter',
    'mmxxvii',
    'latin numbers',
    'year in roman numerals',
    'what is this in roman numerals',
  ],
  equation: 'I = 1, V = 5, X = 10, L = 50, C = 100, D = 500, M = 1000',
  inputs: {
    value: f.text({ label: 'Number or Roman numeral', maxLength: 30 }),
  },
  outputs: {
    result: f.text({ label: 'Converted' }),
    number: f.integer({ label: 'Number', grouping: false }),
    roman: f.text({ label: 'Roman numeral' }),
    breakdown: f.text({ label: 'Breakdown' }),
  },
  compute: ({ value }) => {
    const t = value.trim().toUpperCase();
    let n: number;
    const fromNumber = /^\d+$/.test(t);
    if (fromNumber) {
      n = Number(t);
      check(n >= 1 && n <= 3999, 'Roman numerals cover 1 to 3,999.', 'value');
    } else {
      if (!/^[IVXLCDM]+$/.test(t))
        refuse('Enter a whole number or a Roman numeral using I, V, X, L, C, D, M.', 'value');
      n = 0;
      for (let i = 0; i < t.length; i++) {
        const v = VALUE[t[i]];
        n += i + 1 < t.length && v < VALUE[t[i + 1]] ? -v : v;
      }
      if (n < 1 || n > 3999) refuse('That is not a standard Roman numeral.', 'value');
      const std = write(n);
      check(std === t, `${t} is not standard. ${n} is written ${std}.`, 'value');
    }
    const p = parts(n);
    const roman = write(n);
    return {
      result: fromNumber ? roman : String(n),
      number: n,
      roman,
      breakdown: p.map(([v, s]) => `${s} (${v})`).join(' + '),
    };
  },
  examples: [
    {
      title: 'The year 1994',
      inputs: { value: '1994' },
      outputs: { result: 'MCMXCIV', breakdown: 'M (1000) + CM (900) + XC (90) + IV (4)' },
    },
    {
      title: 'Read a numeral',
      inputs: { value: 'MMXXVII' },
      outputs: { result: '2027', number: 2027 },
    },
    { title: 'Lowercase input', inputs: { value: 'xlix' }, outputs: { number: 49 } },
    { title: 'Largest value', inputs: { value: '3999' }, outputs: { roman: 'MMMCMXCIX' } },
  ],
  refusals: [
    { inputs: { value: 'IIII' }, message: 'written IV' },
    { inputs: { value: '4000' }, message: '1 to 3,999' },
  ],
});

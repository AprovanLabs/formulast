import { check, defineFormula, f, refuse } from 'formulast';

const ONES =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = [
  '',
  'thousand',
  'million',
  'billion',
  'trillion',
  'quadrillion',
  'quintillion',
  'sextillion',
  'septillion',
  'octillion',
  'nonillion',
  'decillion',
];

const CURRENCIES = {
  usd: ['dollar', 'dollars', 'cent', 'cents'],
  eur: ['euro', 'euros', 'cent', 'cents'],
  gbp: ['pound', 'pounds', 'penny', 'pence'],
  inr: ['rupee', 'rupees', 'paisa', 'paise'],
} as const;

function below1000(n: number, and: boolean): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const tail = r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : '');
  if (!h) return tail;
  return `${ONES[h]} hundred${r ? `${and ? ' and ' : ' '}${tail}` : ''}`;
}

function cardinal(digits: string, and: boolean): string {
  const d = digits.replace(/^0+/, '');
  if (!d) return 'zero';
  const groups: number[] = [];
  for (let i = d.length; i > 0; i -= 3) groups.unshift(Number(d.slice(Math.max(0, i - 3), i)));
  const out: string[] = [];
  groups.forEach((g, i) => {
    if (!g) return;
    const scale = SCALES[groups.length - 1 - i];
    const lead = and && out.length && !scale && g < 100 ? 'and ' : '';
    out.push(lead + below1000(g, and) + (scale ? ` ${scale}` : ''));
  });
  return out.join(' ');
}

/** Indian scale: thousands, lakhs (10^5), and crores (10^7), with larger amounts counted in crores. */
function indian(digits: string, and: boolean): string {
  const d = digits.replace(/^0+/, '');
  if (!d) return 'zero';
  const out: string[] = [];
  if (d.length > 7) out.push(`${indian(d.slice(0, -7), and)} crore`);
  const n = Number(d.slice(-7));
  const lakh = Math.floor(n / 1e5);
  const thousand = Math.floor(n / 1000) % 100;
  const rest = n % 1000;
  if (lakh) out.push(`${below1000(lakh, and)} lakh`);
  if (thousand) out.push(`${below1000(thousand, and)} thousand`);
  if (rest) out.push((and && out.length && rest < 100 ? 'and ' : '') + below1000(rest, and));
  return out.join(' ');
}

/** 1234567 becomes 12,34,567. */
const indianGroups = (d: string) =>
  d.length <= 3 ? d : `${d.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${d.slice(-3)}`;

const ODD: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};
function ordinal(words: string) {
  return words.replace(
    /[a-z]+$/,
    (w) => ODD[w] ?? (w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`),
  );
}

export default defineFormula({
  title: 'Number to words',
  summary: 'Spells out a number in English words, as an ordinal, or as an amount of money.',
  about:
    'Writes numbers in words for checks, contracts, and invoices. Large numbers use the short scale, where a billion is a thousand million, up to the decillions, except for Indian rupees, which use lakh and crore. Digits after the decimal point are read one by one. British style adds “and” after hundreds. For money, the amount may have at most two decimal places, and the check form writes the cents as a fraction.',
  tags: [
    'number to words',
    'spell out number',
    'numbers in words',
    'check writing',
    'amount in words',
    'ordinal',
    'how do you write this number',
  ],
  inputs: {
    number: f.text({ label: 'Number', maxLength: 60, help: 'For example 1,234.56 or -42.' }),
    style: f.choice({
      label: 'Write as',
      default: 'cardinal',
      options: {
        cardinal: 'Cardinal (twenty-one)',
        ordinal: 'Ordinal (twenty-first)',
        usd: 'US dollars',
        eur: 'Euros',
        gbp: 'British pounds',
        inr: 'Indian rupees',
      },
    }),
    british: f.boolean({ label: 'British “and” (one hundred and five)', default: false }),
  },
  outputs: {
    words: f.text({ label: 'In words' }),
    capitalized: f.text({ label: 'Capitalized' }),
    cheque: f.optional(f.text({ label: 'Check style' })),
    grouped: f.text({ label: 'In figures' }),
  },
  compute: ({ number, style, british }) => {
    const t = number
      .trim()
      .replace(/^([+-]?)[$€£₹]/, '$1')
      .replace(/−/, '-');
    const m = /^([+-]?)(\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)?(?:\.(\d+))?$/.exec(t);
    if (!m || (!m[2] && !m[3])) refuse('Enter a number such as 1234 or 56.78.', 'number');
    const whole = (m[2] ?? '0').replace(/,/g, '').replace(/^0+(?=\d)/, '');
    const frac = m[3] ?? '';
    check(
      whole.length <= SCALES.length * 3,
      `Numbers can have up to ${SCALES.length * 3} digits before the decimal point.`,
      'number',
    );
    const zero = !/[1-9]/.test(whole + frac);
    const sign = m[1] === '-' && !zero ? 'minus ' : '';
    let words: string;
    let cheque: string | null = null;
    let shown = style === 'inr' ? indianGroups(whole) : whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    if (style === 'cardinal') {
      words =
        sign +
        cardinal(whole, british) +
        (frac ? ` point ${[...frac].map((c) => ONES[Number(c)]).join(' ')}` : '');
      if (frac) shown += `.${frac}`;
    } else if (style === 'ordinal') {
      check(!frac && m[1] !== '-', 'Ordinals need a whole number of zero or more.', 'number');
      words = ordinal(cardinal(whole, british));
    } else {
      check(frac.length <= 2, 'Money amounts take at most two decimal places.', 'number');
      const [one, many, c1, cn] = CURRENCIES[style];
      const cents = Number(frac.padEnd(2, '0'));
      const amount = (style === 'inr' ? indian : cardinal)(whole, british);
      const main = `${amount} ${whole === '1' ? one : many}`;
      const sub = `${cardinal(String(cents), british)} ${cents === 1 ? c1 : cn}`;
      words = sign + (cents === 0 ? main : whole === '0' ? sub : `${main} and ${sub}`);
      const cc = String(cents).padStart(2, '0');
      cheque = `${sign}${amount} and ${cc}/100`;
      cheque = cheque[0].toUpperCase() + cheque.slice(1);
      shown += `.${cc}`;
    }
    return {
      words,
      capitalized: words[0].toUpperCase() + words.slice(1),
      cheque,
      grouped: (sign ? '-' : '') + shown,
    };
  },
  examples: [
    {
      title: 'Invoice amount',
      inputs: { number: '1,234.56', style: 'usd' },
      outputs: {
        words: 'one thousand two hundred thirty-four dollars and fifty-six cents',
        cheque: 'One thousand two hundred thirty-four and 56/100',
        grouped: '1,234.56',
      },
    },
    {
      title: 'British style',
      inputs: { number: '2005', british: true },
      outputs: { words: 'two thousand and five' },
    },
    {
      title: 'Negative decimal',
      inputs: { number: '-40.07' },
      outputs: { words: 'minus forty point zero seven' },
    },
    {
      title: 'Ordinal',
      inputs: { number: '112', style: 'ordinal' },
      outputs: { words: 'one hundred twelfth' },
    },
    {
      title: 'Large number',
      inputs: { number: '7000000900015' },
      outputs: { words: 'seven trillion nine hundred thousand fifteen' },
    },
    {
      title: 'Single units',
      inputs: { number: '1.01', style: 'gbp' },
      outputs: { words: 'one pound and one penny' },
    },
    {
      title: 'Rupees in lakh',
      inputs: { number: '25,00,000', style: 'inr' },
      outputs: { words: 'twenty-five lakh rupees', grouped: '25,00,000.00' },
    },
    {
      title: 'Rupees in crore',
      inputs: { number: '123456789.50', style: 'inr', british: true },
      outputs: {
        words:
          'twelve crore thirty-four lakh fifty-six thousand seven hundred and eighty-nine rupees and fifty paise',
        grouped: '12,34,56,789.50',
      },
    },
    {
      title: 'Lakh crore rupees',
      inputs: { number: '1500000000005', style: 'inr', british: true },
      outputs: { words: 'one lakh fifty thousand crore and five rupees' },
    },
    { title: 'Zero', inputs: { number: '0' }, outputs: { words: 'zero', capitalized: 'Zero' } },
  ],
  refusals: [{ inputs: { number: '1.234', style: 'usd' }, message: 'two decimal places' }],
});

import { check, defineFormula, f, gcd } from 'formulast';

/** Closest fraction to x with a denominator up to `most`, by continued fractions. */
function fraction(x: number, most = 1000): [number, number] {
  if (x < 1) {
    const [a, b] = fraction(1 / x, most);
    return [b, a];
  }
  let [h0, h1, k0, k1] = [0, 1, 1, 0];
  let v = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(v);
    const k2 = a * k1 + k0;
    if (k2 > most) {
      const m = Math.floor((most - k0) / k1);
      const [hs, ks] = [h0 + m * h1, k0 + m * k1];
      if (m > 0 && Math.abs(hs / ks - x) < Math.abs(h1 / k1 - x)) return [hs, ks];
      break;
    }
    [h0, h1, k0, k1] = [h1, a * h1 + h0, k1, k2];
    if (Math.abs(h1 / k1 - x) <= 1e-9 * x) break;
    v = 1 / (v - a);
  }
  return [h1, k1];
}

const american = (o: number) => {
  const a = o >= 1 - 1e-12 ? 100 * o : -100 / o;
  const r = Math.round(a * 100) / 100;
  return r > 0 ? `+${r}` : String(r);
};

export default defineFormula({
  title: 'Odds conversion',
  summary:
    'Converts between a probability and fractional, decimal, American, and statistical odds.',
  about:
    'Enter a chance in any one format to see it in the others. Statistical odds compare the chance that something happens with the chance that it doesn’t, so 75% is odds of 3, or 3 to 1 on. Betting odds run the other way: fractional odds of 5/2 pay 5 for every 2 staked, decimal odds give the total return per unit staked, and American odds give the profit on a 100 stake (positive) or the stake needed to win 100 (negative). Probabilities read from a bookmaker’s prices include the margin, so they add up to more than 100%. Fractions are rounded to a denominator of at most 1,000.',
  tags: [
    'odds to probability',
    'implied probability',
    'american odds',
    'moneyline',
    'decimal odds',
    'fractional odds',
    'betting odds',
    'how to convert odds',
  ],
  equation:
    'odds = p ÷ (1 − p)\ndecimal = 1 ÷ p\nfractional = (1 − p) ÷ p\nAmerican = 100 × fractional if fractional ≥ 1, else −100 ÷ fractional',
  sources: [
    {
      title: 'J. M. Bland and D. G. Altman, Statistics notes: The odds ratio, BMJ 320 (2000)',
      url: 'https://doi.org/10.1136/bmj.320.7247.1468',
    },
  ],
  inputs: {
    from: f.choice({
      label: 'Convert from',
      default: 'probability',
      options: {
        probability: 'Probability',
        fractional: 'Fractional odds (5/2)',
        decimal: 'Decimal odds (3.5)',
        american: 'American odds (+250)',
        ratio: 'Statistical odds (0.4)',
      },
    }),
    probability: f.optional(
      f.percent({ label: 'Probability', min: 0.001, max: 99.999, when: { from: 'probability' } }),
    ),
    fractional: f.optional(
      f.text({
        label: 'Fractional odds',
        help: 'Such as 5/2, 5-2, or evens.',
        maxLength: 30,
        when: { from: 'fractional' },
      }),
    ),
    decimal: f.optional(
      f.number({ label: 'Decimal odds', min: 1.00001, max: 100000, when: { from: 'decimal' } }),
    ),
    moneyline: f.optional(
      f.number({
        label: 'American odds',
        help: 'At least +100 or at most −100.',
        min: -1e7,
        max: 1e7,
        grouping: false,
        when: { from: 'american' },
      }),
    ),
    ratio: f.optional(
      f.number({
        label: 'Statistical odds',
        help: 'p ÷ (1 − p).',
        min: 0.00001,
        max: 100000,
        when: { from: 'ratio' },
      }),
    ),
  },
  outputs: {
    chance: f.percent({ label: 'Probability' }),
    fractionalOdds: f.text({ label: 'Fractional odds' }),
    decimalOdds: f.number({ label: 'Decimal odds' }),
    americanOdds: f.text({ label: 'American odds' }),
    odds: f.number({ label: 'Statistical odds', help: 'p ÷ (1 − p).' }),
    forAgainst: f.text({ label: 'Odds for : against' }),
    oneIn: f.number({ label: 'One in' }),
  },
  headline: { from: { probability: 'fractionalOdds' } },
  compute: (i) => {
    // o is the payout ratio (1 − p) ÷ p.
    let o: number;
    let exact: [number, number] | null = null;
    if (i.from === 'probability') {
      check(i.probability !== null, 'Enter a probability.', 'probability');
      o = (100 - i.probability) / i.probability;
    } else if (i.from === 'decimal') {
      check(i.decimal !== null, 'Enter the decimal odds.', 'decimal');
      o = i.decimal - 1;
    } else if (i.from === 'american') {
      const a = i.moneyline;
      check(a !== null, 'Enter the American odds.', 'moneyline');
      check(Math.abs(a) >= 100, 'American odds are at least +100 or at most −100.', 'moneyline');
      o = a > 0 ? a / 100 : 100 / -a;
    } else if (i.from === 'ratio') {
      check(i.ratio !== null, 'Enter the odds.', 'ratio');
      o = 1 / i.ratio;
    } else {
      check(i.fractional !== null, 'Enter the fractional odds.', 'fractional');
      const t = i.fractional.trim().toLowerCase().replace(/\s+/g, '');
      const m = /^evens?$/.test(t)
        ? ['', '1', '1']
        : /^(\d{1,9}(?:\.\d{1,6})?)(?:\/|-|:|to)(\d{1,9}(?:\.\d{1,6})?)$/.exec(t);
      check(m, 'Write fractional odds such as 5/2.', 'fractional');
      const [a, b] = [Number(m[1]), Number(m[2])];
      check(a > 0 && b > 0, 'Both parts of the fraction must be above zero.', 'fractional');
      o = a / b;
      check(o >= 1e-5 && o <= 1e5, 'Keep the odds between 1/100000 and 100000/1.', 'fractional');
      if (Number.isInteger(a) && Number.isInteger(b)) {
        const g = gcd(a, b);
        exact = [a / g, b / g];
      }
    }
    const [a, b] = exact ?? fraction(o);
    const p = 1 / (1 + o);
    return {
      chance: 100 * p,
      fractionalOdds: `${a}/${b}`,
      decimalOdds: 1 + o,
      americanOdds: american(o),
      odds: 1 / o,
      forAgainst: `${b} : ${a}`,
      oneIn: 1 + o,
    };
  },
  examples: [
    {
      title: 'A 40% chance',
      inputs: { probability: 40 },
      outputs: {
        fractionalOdds: '3/2',
        decimalOdds: 2.5,
        americanOdds: '+150',
        odds: 0.6666666667,
        forAgainst: '2 : 3',
      },
    },
    {
      title: 'Fractional 5/2',
      inputs: { from: 'fractional', fractional: '5/2' },
      outputs: { chance: 28.57142857, decimalOdds: 3.5, americanOdds: '+250' },
    },
    {
      title: 'Favorite at −200',
      inputs: { from: 'american', moneyline: -200 },
      outputs: { chance: 66.66666667, decimalOdds: 1.5, fractionalOdds: '1/2', odds: 2 },
    },
    {
      title: 'Decimal 1.91',
      inputs: { from: 'decimal', decimal: 1.91 },
      outputs: { chance: 52.35602094, americanOdds: '-109.89', fractionalOdds: '91/100' },
    },
    {
      title: 'Statistical odds of 3',
      inputs: { from: 'ratio', ratio: 3 },
      outputs: { chance: 75, americanOdds: '-300', fractionalOdds: '1/3' },
    },
  ],
  refusals: [
    { inputs: { from: 'american', moneyline: 50 }, message: '+100' },
    { inputs: { from: 'fractional', fractional: 'abc' }, message: '5/2' },
  ],
});

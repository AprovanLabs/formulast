import { check, defineFormula, f, refuse } from 'formulast';
import { oddsAgainst } from '../_shared/odds';

export default defineFormula({
  title: 'Dice probability',
  summary:
    'Gives the exact chance of rolling a total with any number of dice, plus the full distribution.',
  about:
    'Write the roll in dice notation, such as 2d6, 3d8+2, or d20. Every face is equally likely, and the distribution is computed exactly. Choose whether you want the chance of hitting at least, at most, or exactly a target. For very wide ranges the chart groups neighboring totals together. Rolls that drop or reroll dice are not covered.',
  tags: [
    'dice',
    'dice odds',
    'd20',
    '2d6',
    'd&d',
    'tabletop',
    'rpg',
    'board games',
    'what are the odds of this roll',
  ],
  equation:
    'ways(n dice, total t) = Σ ways(n − 1 dice, t − face)\nP(t) = ways ÷ sidesⁿ\nmean = n × (sides + 1) ÷ 2 + modifier',
  chart: {
    type: 'bar',
    table: 'distribution',
    x: 'total',
    y: ['chance'],
    title: 'Chance of each total',
  },
  inputs: {
    roll: f.text({ label: 'Dice', maxLength: 20, help: 'Such as 2d6, d20, or 4d6+3.' }),
    target: f.integer({ label: 'Target total', min: -10000, max: 100000 }),
    compare: f.choice({
      label: 'Chance of rolling',
      default: 'atLeast',
      options: {
        atLeast: 'At least the target',
        atMost: 'At most the target',
        exactly: 'Exactly the target',
      },
    }),
  },
  outputs: {
    probability: f.percent({
      label: 'Chance of the target or more',
      decimals: 2,
      follows: {
        compare: {
          atMost: { label: 'Chance of the target or less' },
          exactly: { label: 'Chance of exactly the target' },
        },
      },
    }),
    odds: f.text({ label: 'Odds against' }),
    average: f.number({ label: 'Average roll', decimals: 2 }),
    range: f.text({ label: 'Possible totals' }),
    distribution: f.table({
      label: 'Distribution',
      columns: {
        total: f.text({ label: 'Total' }),
        chance: f.percent({ label: 'Chance', decimals: 2 }),
        atLeast: f.percent({ label: 'At least', decimals: 2 }),
      },
    }),
  },
  compute: ({ roll, target, compare }) => {
    const m = /^\s*(\d{0,3})\s*d\s*(\d{1,4})\s*(?:([+-])\s*(\d{1,4}))?\s*$/i.exec(roll);
    if (!m) refuse('Write the roll as dice notation, such as 2d6 or 3d8+2.', 'roll');
    const n = m[1] ? +m[1] : 1;
    const s = +m[2];
    const mod = m[4] ? (m[3] === '-' ? -1 : 1) * +m[4] : 0;
    check(n >= 1 && n <= 100, 'Roll between 1 and 100 dice.', 'roll');
    check(s >= 2 && s <= 1000, 'Dice need between 2 and 1,000 sides.', 'roll');
    check(
      n * n * s <= 40000,
      'That is too many dice with that many sides. Try fewer dice.',
      'roll',
    );
    // p[i] is the chance of a sum i above the minimum.
    let p = new Float64Array(1).fill(1);
    for (let d = 0; d < n; d++) {
      const len = p.length + s - 1;
      const q = new Float64Array(len);
      let acc = 0;
      for (let i = 0; i < len; i++) {
        if (i < p.length) acc += p[i];
        if (i >= s) acc -= p[i - s];
        q[i] = Math.max(acc, 0) / s;
      }
      p = q;
    }
    const lo = n + mod;
    const hi = n * s + mod;
    let prob = 0;
    for (let i = 0; i < p.length; i++) {
      const t = lo + i;
      if (compare === 'atLeast' ? t >= target : compare === 'atMost' ? t <= target : t === target)
        prob += p[i];
    }
    prob = Math.min(1, prob);
    const width = Math.ceil(p.length / 60);
    const distribution = [];
    let above = 0;
    for (let end = p.length - 1; end >= 0; ) {
      const start = Math.floor(end / width) * width;
      let c = 0;
      for (let i = start; i <= end; i++) c += p[i];
      above += c;
      distribution.push({
        total: start === end ? `${lo + start}` : `${lo + start}–${lo + end}`,
        chance: c * 100,
        atLeast: Math.min(1, above) * 100,
      });
      end = start - 1;
    }
    return {
      probability: prob * 100,
      odds: oddsAgainst(prob),
      average: (n * (s + 1)) / 2 + mod,
      range: `${lo} to ${hi}`,
      distribution: distribution.reverse(),
    };
  },
  examples: [
    {
      title: 'At least 10 on 2d6',
      inputs: { roll: '2d6', target: 10 },
      outputs: { probability: 16.6667, odds: '5 : 1', average: 7, range: '2 to 12' },
      tolerance: 0.0001,
    },
    {
      title: 'Exactly 7 on 2d6',
      inputs: { roll: '2d6', target: 7, compare: 'exactly' },
      outputs: { probability: 16.6667 },
      tolerance: 0.0001,
    },
    {
      title: 'd20+5 against 15',
      inputs: { roll: 'd20+5', target: 15 },
      outputs: { probability: 55, average: 15.5 },
    },
    {
      title: '3d6 of 9 or less',
      inputs: { roll: '3d6', target: 9, compare: 'atMost' },
      outputs: { probability: 37.5 },
    },
    {
      title: '8d6 for 30 or more',
      inputs: { roll: '8d6', target: 30 },
      outputs: { probability: 38.0172, average: 28 },
      tolerance: 0.0001,
    },
  ],
  refusals: [{ inputs: { roll: 'two dice', target: 5 }, message: 'dice notation' }],
});

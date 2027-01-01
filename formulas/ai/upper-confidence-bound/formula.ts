import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Upper confidence bound',
  summary: 'Scores a choice by its average reward plus a bonus for how little it has been tried.',
  about:
    'UCB1 balances exploiting what has worked with exploring what is uncertain. Multi-armed bandits and Monte Carlo tree search pick the option with the highest score. The exploration bonus shrinks as an option is tried more often. Rewards are assumed to lie between 0 and 1.',
  tags: [
    'ucb1',
    'uct',
    'bandit',
    'monte carlo tree search',
    'mcts',
    'reinforcement learning',
    'exploration',
  ],
  equation: 'UCB1 = reward ÷ plays + c × √(ln(total plays) ÷ plays)\nc = √2 by default',
  sources: [
    {
      title:
        'Auer, Cesa-Bianchi, and Fischer, Finite-time Analysis of the Multiarmed Bandit Problem (2002)',
      url: 'https://doi.org/10.1023/A:1013689704352',
    },
  ],
  inputs: {
    reward: f.number({
      label: 'Total reward',
      min: 0,
      max: 1e12,
      help: 'Wins, or the sum of rewards between 0 and 1.',
    }),
    plays: f.integer({ label: 'Plays of this option', min: 1, max: 1e12 }),
    totalPlays: f.integer({
      label: 'Total plays',
      min: 1,
      max: 1e12,
      help: 'Across all options, or visits to the parent node.',
    }),
    exploration: f.number({
      label: 'Exploration constant',
      min: 0,
      max: 100,
      step: 0.1,
      default: Math.SQRT2,
      advanced: true,
    }),
  },
  outputs: {
    score: f.number({ label: 'UCB score', decimals: 4 }),
    average: f.number({ label: 'Average reward', decimals: 4 }),
    bonus: f.number({ label: 'Exploration bonus', decimals: 4 }),
    curve: f.table({
      label: 'Bonus by plays',
      columns: {
        n: f.integer({ label: 'Plays' }),
        b: f.number({ label: 'Exploration bonus', decimals: 3 }),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'n',
    y: ['b'],
    title: 'How the bonus shrinks with more plays',
  },
  compute: ({ reward, plays, totalPlays, exploration }) => {
    check(reward <= plays, 'Total reward cannot exceed the number of plays.', 'reward');
    check(
      plays <= totalPlays,
      'Total plays must be at least the plays of this option.',
      'totalPlays',
    );
    const bonusAt = (n: number) => exploration * Math.sqrt(Math.log(totalPlays) / n);
    const average = reward / plays;
    const top = Math.min(totalPlays, Math.max(20, plays * 4));
    const ns = new Set<number>();
    for (let i = 0; i <= 40; i++) ns.add(Math.max(1, Math.round(1 + ((top - 1) * i) / 40)));
    return {
      score: average + bonusAt(plays),
      average,
      bonus: bonusAt(plays),
      curve: [...ns].map((n) => ({ n, b: bonusAt(n) })),
    };
  },
  examples: [
    {
      title: 'Six wins in ten',
      inputs: { reward: 6, plays: 10, totalPlays: 100 },
      outputs: { average: 0.6, bonus: 0.959705, score: 1.559705 },
      tolerance: 1e-5,
    },
    {
      title: 'First move',
      inputs: { reward: 0, plays: 1, totalPlays: 2 },
      outputs: { score: 1.17741 },
      tolerance: 1e-5,
    },
    {
      title: 'No exploration',
      inputs: { reward: 3, plays: 4, totalPlays: 10, exploration: 0 },
      outputs: { score: 0.75 },
    },
  ],
  refusals: [{ inputs: { reward: 5, plays: 4, totalPlays: 10 }, message: 'cannot exceed' }],
});

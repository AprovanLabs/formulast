import { defineFormula, f, sum } from 'formulast';

const expected = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400));
const SCORE = { win: 1, draw: 0.5, loss: 0 };

export default defineFormula({
  title: 'Elo rating',
  summary: 'Updates a player’s Elo rating after one or more games and shows the expected score.',
  about:
    'The Elo system, devised for chess and used across many games and sports, predicts results from the gap between two ratings. A 200-point favorite is expected to score about 76%. After playing, the rating moves by the K-factor times the difference between actual and expected score. A higher K reacts faster; FIDE uses 40 for new players and 10 or 20 for established ones. All games here are scored against the starting rating, as in a tournament. Official bodies may round or cap rating gaps.',
  tags: [
    'elo',
    'chess rating',
    'rating change',
    'k-factor',
    'fide',
    'expected score',
    'ranking',
    'chess',
    'how will my rating change',
  ],
  equation: 'E = 1 ÷ (1 + 10^((opponent − player) ÷ 400))\nnew rating = rating + K × (score − E)',
  sources: [
    { title: 'Arpad E. Elo, The Rating of Chessplayers, Past and Present (1978)' },
    {
      title: 'FIDE Handbook, B.02 Rating Regulations',
      url: 'https://handbook.fide.com/chapter/B022024',
    },
  ],
  inputs: {
    rating: f.number({ label: 'Your rating', min: 0, max: 5000 }),
    games: f.table({
      label: 'Games',
      min: 1,
      max: 50,
      columns: {
        opponent: f.number({ label: 'Opponent rating', min: 0, max: 5000 }),
        result: f.choice({ label: 'Result', options: { win: 'Win', draw: 'Draw', loss: 'Loss' } }),
      },
    }),
    k: f.number({ label: 'K-factor', min: 1, max: 200, default: 20 }),
  },
  outputs: {
    newRating: f.number({ label: 'New rating', decimals: 1 }),
    change: f.number({ label: 'Change', decimals: 1 }),
    score: f.number({ label: 'Your score' }),
    expectedScore: f.number({ label: 'Expected score', decimals: 2 }),
    breakdown: f.table({
      label: 'Game by game',
      columns: {
        opponent: f.number({ label: 'Opponent' }),
        expected: f.percent({ label: 'Expected', decimals: 1 }),
        points: f.number({ label: 'Score' }),
        delta: f.number({ label: 'Change', decimals: 1 }),
      },
    }),
  },
  compute: ({ rating, games, k }) => {
    const breakdown = games.map((g) => {
      const e = expected(rating, g.opponent);
      const s = SCORE[g.result];
      return { opponent: g.opponent, expected: e * 100, points: s, delta: k * (s - e) };
    });
    const change = sum(breakdown.map((b) => b.delta));
    return {
      newRating: rating + change,
      change,
      score: sum(breakdown.map((b) => b.points)),
      expectedScore: sum(breakdown.map((b) => b.expected)) / 100,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Five-round tournament',
      inputs: {
        rating: 1613,
        k: 32,
        games: [
          { opponent: 1609, result: 'loss' },
          { opponent: 1477, result: 'draw' },
          { opponent: 1388, result: 'win' },
          { opponent: 1586, result: 'win' },
          { opponent: 1720, result: 'loss' },
        ],
      },
      outputs: { score: 2.5, expectedScore: 2.8666, newRating: 1601.2699 },
      tolerance: 0.0001,
    },
    {
      title: 'Underdog wins',
      inputs: { rating: 1700, games: [{ opponent: 1900, result: 'win' }] },
      outputs: { newRating: 1715.1949, breakdown: [{ expected: 24.0253 }] },
      tolerance: 0.0001,
    },
    {
      title: 'Draw between equals',
      inputs: { rating: 1500, games: [{ opponent: 1500, result: 'draw' }] },
      outputs: { newRating: 1500, expectedScore: 0.5 },
    },
  ],
});

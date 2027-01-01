import { check, defineFormula, f } from 'formulast';

const SCALE = 173.7178;
const SCORE = { win: 1, draw: 0.5, loss: 0 };
const EPS = 0.000001;

/** Step 5 of Glickman's paper: the Illinois method for the new volatility. */
function nextVolatility(sigma: number, phi: number, v: number, delta: number, tau: number) {
  const a = Math.log(sigma * sigma);
  const fn = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - d)) / (2 * d * d) - (x - a) / (tau * tau);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (fn(a - k * tau) < 0 && k < 1000) k++;
    B = a - k * tau;
  }
  let fA = fn(A);
  let fB = fn(B);
  for (let i = 0; i < 200 && Math.abs(B - A) > EPS; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    if (!Number.isFinite(C)) break;
    const fC = fn(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  return Math.exp(A / 2);
}

export default defineFormula({
  title: 'Glicko rating',
  summary:
    'Updates a player’s Glicko-2 rating, rating deviation, and volatility after a rating period.',
  about:
    'Glicko-2 extends Elo with a rating deviation (RD), which measures how uncertain a rating is, and a volatility, which measures how erratic results have been. All games in one rating period count as played at once against the starting ratings. Glickman suggests 1500, an RD of 350, and a volatility of 0.06 for new players, and periods long enough for 10 to 15 games per player. Leave the games empty for an idle period: the rating holds and the RD grows. The 95% interval is the rating plus or minus two RDs. Sites that use Glicko-2 often add their own caps or floors.',
  tags: [
    'glicko',
    'glicko-2',
    'rating deviation',
    'chess rating',
    'elo',
    'volatility',
    'ranking',
    'chess',
    'how does glicko rating change',
  ],
  equation:
    'μ = (rating − 1500) ÷ 173.7178, φ = RD ÷ 173.7178\ng(φ) = 1 ÷ √(1 + 3φ² ÷ π²)\nE = 1 ÷ (1 + e^(−g(φⱼ)(μ − μⱼ)))\nv = 1 ÷ Σ g(φⱼ)² Eⱼ (1 − Eⱼ)\nφ* = √(φ² + σ′²)\nφ′ = 1 ÷ √(1 ÷ φ*² + 1 ÷ v)\nμ′ = μ + φ′² Σ g(φⱼ)(sⱼ − Eⱼ)',
  sources: [
    {
      title: 'Mark E. Glickman, Example of the Glicko-2 system',
      url: 'https://www.glicko.net/glicko/glicko2.pdf',
    },
  ],
  inputs: {
    rating: f.number({ label: 'Your rating', min: 0, max: 4000 }),
    deviation: f.number({
      label: 'Your rating deviation',
      min: 10,
      max: 500,
      default: 350,
      help: 'Uncertainty in the rating. New players start at 350.',
    }),
    games: f.table({
      label: 'Games in this rating period',
      max: 100,
      default: [],
      help: 'Leave empty for a period with no games.',
      columns: {
        opponent: f.number({ label: 'Opponent rating', min: 0, max: 4000 }),
        opponentDeviation: f.number({ label: 'Opponent RD', min: 10, max: 500, default: 350 }),
        result: f.choice({ label: 'Result', options: { win: 'Win', draw: 'Draw', loss: 'Loss' } }),
      },
    }),
    volatility: f.number({
      label: 'Your volatility',
      min: 0.001,
      max: 5,
      step: 0.01,
      default: 0.06,
      advanced: true,
    }),
    tau: f.number({
      label: 'System constant τ',
      min: 0.2,
      max: 1.2,
      step: 0.1,
      default: 0.5,
      advanced: true,
      help: 'Lower values keep volatility steadier. Glickman suggests 0.3 to 1.2, or as low as 0.2.',
    }),
  },
  outputs: {
    newRating: f.number({ label: 'New rating', decimals: 1 }),
    change: f.number({ label: 'Rating change', decimals: 1 }),
    newDeviation: f.number({ label: 'New rating deviation', decimals: 1 }),
    newVolatility: f.number({ label: 'New volatility', decimals: 5 }),
    low: f.number({ label: 'Low end of 95% interval', decimals: 0 }),
    high: f.number({ label: 'High end of 95% interval', decimals: 0 }),
    score: f.optional(f.number({ label: 'Your score' })),
    expectedScore: f.optional(f.number({ label: 'Expected score', decimals: 2 })),
    breakdown: f.table({
      label: 'Game by game',
      columns: {
        opponent: f.number({ label: 'Opponent' }),
        expected: f.percent({ label: 'Expected', decimals: 1 }),
        points: f.number({ label: 'Score' }),
      },
    }),
  },
  compute: ({ rating, deviation, games, volatility, tau }) => {
    const mu = (rating - 1500) / SCALE;
    const phi = deviation / SCALE;
    let info = 0;
    let gain = 0;
    let score = 0;
    let expected = 0;
    const breakdown = games.map((g) => {
      const pj = g.opponentDeviation / SCALE;
      const gj = 1 / Math.sqrt(1 + (3 * pj * pj) / (Math.PI * Math.PI));
      const e = 1 / (1 + Math.exp(-gj * (mu - (g.opponent - 1500) / SCALE)));
      const s = SCORE[g.result];
      info += gj * gj * e * (1 - e);
      gain += gj * (s - e);
      score += s;
      expected += e;
      return { opponent: g.opponent, expected: e * 100, points: s };
    });
    let sigma = volatility;
    let mu2 = mu;
    let phi2 = Math.sqrt(phi * phi + sigma * sigma);
    if (games.length) {
      check(info > 0, 'These rating gaps are too wide to update from.', 'games');
      const v = 1 / info;
      sigma = nextVolatility(volatility, phi, v, v * gain, tau);
      phi2 = 1 / Math.sqrt(1 / (phi * phi + sigma * sigma) + info);
      mu2 = mu + phi2 * phi2 * gain;
    }
    const newRating = games.length ? mu2 * SCALE + 1500 : rating;
    const newDeviation = phi2 * SCALE;
    return {
      newRating,
      change: newRating - rating,
      newDeviation,
      newVolatility: sigma,
      low: newRating - 2 * newDeviation,
      high: newRating + 2 * newDeviation,
      score: games.length ? score : null,
      expectedScore: games.length ? expected : null,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Glickman’s worked example',
      inputs: {
        rating: 1500,
        deviation: 200,
        volatility: 0.06,
        tau: 0.5,
        games: [
          { opponent: 1400, opponentDeviation: 30, result: 'win' },
          { opponent: 1550, opponentDeviation: 100, result: 'loss' },
          { opponent: 1700, opponentDeviation: 300, result: 'loss' },
        ],
      },
      outputs: {
        newRating: 1464.06,
        newDeviation: 151.52,
        newVolatility: 0.05999,
        breakdown: [{ expected: 63.9 }, { expected: 43.2 }, { expected: 30.3 }],
      },
      tolerance: 0.05,
    },
    {
      title: 'A new player’s first games',
      inputs: {
        rating: 1500,
        games: [
          { opponent: 1600, opponentDeviation: 80, result: 'win' },
          { opponent: 1700, opponentDeviation: 60, result: 'draw' },
        ],
      },
      outputs: { newRating: 1734.9867, newDeviation: 216.8725, score: 1.5, expectedScore: 0.60801 },
      tolerance: 0.001,
    },
    {
      title: 'Four upsets raise volatility',
      inputs: {
        rating: 1800,
        deviation: 60,
        tau: 1,
        games: [
          { opponent: 2000, opponentDeviation: 60, result: 'win' },
          { opponent: 2000, opponentDeviation: 60, result: 'win' },
          { opponent: 2000, opponentDeviation: 60, result: 'win' },
          { opponent: 2000, opponentDeviation: 60, result: 'win' },
        ],
      },
      outputs: { newRating: 1858.3371, newDeviation: 58.4071, newVolatility: 0.0603733 },
      tolerance: 0.001,
    },
    {
      title: 'An idle rating period',
      inputs: { rating: 1650, deviation: 80 },
      outputs: { newRating: 1650, change: 0, newDeviation: 80.6761, score: null },
      tolerance: 0.0001,
    },
  ],
});

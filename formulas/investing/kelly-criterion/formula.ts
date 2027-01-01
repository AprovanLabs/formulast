import { defineFormula, f } from 'formulast';
import { ADVICE, axis, money, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Kelly criterion',
  summary:
    'Finds the share of capital to stake on a repeated bet or trade to maximize long-run growth.',
  about:
    'The Kelly criterion picks the stake that maximizes the expected logarithm of wealth over many repeated, independent bets. Enter the chance of winning and the average win and loss as percentages of the amount staked. For an even-money bet both are 100%. A fraction above 100% would require borrowing. Full Kelly produces deep drawdowns and is very sensitive to errors in the inputs, so many practitioners use half or a quarter of it. A negative result means there is no edge and the suggested stake is zero.',
  tags: [
    'kelly',
    'kelly formula',
    'bet sizing',
    'position sizing',
    'half kelly',
    'risk management',
    'trading',
    'edge',
    'how much should i bet',
  ],
  equation:
    'f* = p ÷ L − (1 − p) ÷ W\nW, L = gain and loss as fractions of the stake\nlog growth g = p·ln(1 + fW) + (1 − p)·ln(1 − fL)\nexpected growth = e^g − 1',
  sources: [
    {
      title:
        'J. L. Kelly Jr., “A New Interpretation of Information Rate”, Bell System Technical Journal (1956)',
      url: 'https://doi.org/10.1002/j.1538-7305.1956.tb03809.x',
    },
  ],
  caution: ADVICE,
  inputs: {
    winRate: f.percent({ label: 'Chance of winning', min: 0.1, max: 99.9 }),
    win: f.percent({ label: 'Average gain on a win', min: 0.1, max: 10000 }),
    loss: f.percent({
      label: 'Average loss on a loss',
      min: 0.1,
      max: 1000,
      default: 100,
      help: '100% when a loss costs the whole stake.',
    }),
    fraction: f.percent({ label: 'Share of full Kelly to use', min: 1, max: 100, default: 50 }),
    bankroll: f.optional(f.money({ label: 'Capital', min: 1, max: 1e12 })),
  },
  outputs: {
    stake: pct('Suggested stake'),
    full: pct('Full Kelly fraction'),
    amount: f.optional(money('Suggested amount')),
    edge: pct('Expected return per stake'),
    growth: pct('Expected growth per bet', 3),
    curve: f.table({
      label: 'Growth by stake',
      columns: { size: pct('Stake', 1), rate: pct('Growth per bet', 3) },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'size',
    y: ['rate'],
    title: 'Long-run growth by stake size',
  },
  compute: ({ winRate, win, loss, fraction, bankroll }) => {
    const p = winRate / 100;
    const W = win / 100;
    const L = loss / 100;
    const full = p / L - (1 - p) / W;
    const f0 = Math.max(0, full) * (fraction / 100);
    const g = (x: number) => p * Math.log1p(x * W) + (1 - p) * Math.log1p(-x * L);
    const hi = Math.min(0.95 / L, full > 0 ? full * 2.2 : 0.5 / L);
    return {
      stake: f0 * 100,
      full: full * 100,
      amount: bankroll === null ? null : bankroll * f0,
      edge: (p * W - (1 - p) * L) * 100,
      growth: Math.expm1(g(f0)) * 100,
      curve: axis(0, Math.min(hi, 0.9 / L))
        .filter((x) => x * L < 0.99)
        .map((x) => ({ size: x * 100, rate: Math.expm1(g(x)) * 100 })),
    };
  },
  examples: [
    {
      title: 'Trading system, half Kelly',
      inputs: { winRate: 55, win: 60, loss: 50, fraction: 50, bankroll: 20000 },
      outputs: {
        stake: 17.5,
        full: 35,
        amount: 3500,
        edge: 10.5,
        growth: 1.380410599,
      },
    },
    {
      title: 'Biased coin, even money',
      inputs: { winRate: 60, win: 100, loss: 100, fraction: 100, bankroll: null },
      outputs: { full: 20, stake: 20, edge: 20 },
    },
    {
      title: 'No edge',
      inputs: { winRate: 40, win: 100, loss: 100, bankroll: null },
      outputs: { full: -20, stake: 0, growth: 0 },
    },
  ],
});

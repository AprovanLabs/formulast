import { defineFormula, f, quantile } from 'formulast';
import { currencyInput, inCurrency } from 'formulast/lib/money';
import { random } from 'formulast/lib/random';

export default defineFormula({
  title: 'Savings fan',
  summary: 'Simulates a range of savings outcomes from a seed.',
  about: 'A fixture for tests. It simulates yearly returns and draws the spread of outcomes.',
  tags: ['simulation', 'savings'],
  inputs: {
    balance: f.money({
      label: 'Balance',
      min: 100,
      max: 1e7,
      default: 10000,
      follows: inCurrency(),
    }),
    goal: f.money({ label: 'Goal', min: 100, max: 1e8, default: 20000, follows: inCurrency() }),
    years: f.integer({ label: 'Years', min: 2, max: 30, default: 15 }),
    seed: f.seed(),
    currency: currencyInput(),
  },
  outputs: {
    chance: f.percent({ label: 'Chance of reaching the goal' }),
    path: f.hidden(
      f.table({
        label: 'Path',
        columns: {
          year: f.integer({ label: 'Year' }),
          low: f.money({ label: '10th percentile', follows: inCurrency() }),
          mid: f.money({ label: 'Median', follows: inCurrency() }),
          high: f.money({ label: '90th percentile', follows: inCurrency() }),
        },
      }),
    ),
  },
  chart: {
    type: 'band',
    table: 'path',
    x: 'year',
    y: ['mid'],
    bands: [['low', 'high']],
    lines: [{ y: 'goal', label: 'Goal' }],
  },
  compute: ({ balance, goal, years, seed }) => {
    const r = random(seed);
    let now = Array.from({ length: 100 }, () => balance);
    const row = (year: number) => ({
      year,
      low: quantile(now, 0.1),
      mid: quantile(now, 0.5),
      high: quantile(now, 0.9),
    });
    const path = [row(0)];
    for (let y = 1; y <= years; y++) {
      now = now.map((v) => v * Math.exp(r.normal(0.05, 0.12)));
      path.push(row(y));
    }
    return { chance: now.filter((v) => v >= goal).length, path };
  },
  checks: {
    'Bands are ordered': (o) =>
      o.path.every((p) => p.low <= p.mid && p.mid <= p.high) || 'bands cross',
  },
  examples: [
    { title: 'Fifteen years', inputs: {}, outputs: {} },
    { title: 'Five years', inputs: { years: 5, seed: 7, currency: 'EUR' }, outputs: {} },
  ],
});

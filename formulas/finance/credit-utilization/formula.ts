import { defineFormula, f, sum } from 'formulast';
import { money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Credit utilization',
  summary: 'Measures how much of your available credit you are using, overall and card by card.',
  about:
    'Credit utilization is your revolving balances divided by your credit limits. Scoring models weigh it heavily, and many look at individual cards as well as the total. Keeping it under 30% is common guidance, and people with the highest scores often stay under 10%. Issuers usually report the statement balance, so paying before the statement closes lowers the figure. Installment loans such as mortgages do not count.',
  tags: [
    'credit utilization',
    'credit score',
    'credit card',
    'credit limit',
    'utilization ratio',
    'fico',
    'debt',
    'what is my credit utilization',
  ],
  equation:
    'utilization = total balances ÷ total limits\npay down = max(0, balances − target × limits)',
  sources: [
    {
      title: 'Consumer Financial Protection Bureau, How do I get and keep a good credit score?',
      url: 'https://www.consumerfinance.gov/ask-cfpb/how-do-i-get-and-keep-a-good-credit-score-en-318/',
    },
  ],
  inputs: {
    cards: f.table({
      label: 'Cards and credit lines',
      min: 1,
      max: 30,
      columns: {
        name: f.text({ label: 'Card', maxLength: 40 }),
        balance: f.money({ label: 'Balance', min: 0, max: 1e9 }),
        limit: f.money({ label: 'Limit', min: 1, max: 1e9 }),
      },
    }),
    target: rate('Target utilization', { default: 30, step: 1 }),
  },
  outputs: {
    utilization: pct('Overall utilization', 1),
    reading: f.text({ label: 'Reading' }),
    payDown: money('Pay down to reach your target'),
    balances: money('Total balances'),
    limits: money('Total limits'),
    available: money('Credit available'),
    highest: pct('Highest single card', 1),
    perCard: f.table({
      label: 'By card',
      columns: {
        name: f.text({ label: 'Card' }),
        used: pct('Used', 1),
        toTarget: money('To reach target'),
      },
    }),
  },
  compute: ({ cards, target }) => {
    const balances = sum(cards.map((c) => c.balance));
    const limits = sum(cards.map((c) => c.limit));
    const utilization = (balances / limits) * 100;
    const need = (b: number, l: number) => Math.max(0, b - (l * target) / 100);
    const perCard = cards.map((c, i) => ({
      name: c.name.trim() || `Card ${i + 1}`,
      used: (c.balance / c.limit) * 100,
      toTarget: need(c.balance, c.limit),
    }));
    return {
      utilization,
      reading:
        utilization < 10
          ? 'Under 10%: typical of the highest scores'
          : utilization < 30
            ? 'Under 30%: within common guidance'
            : utilization <= 100
              ? '30% or more: may weigh on your score'
              : 'Over your total limit',
      payDown: need(balances, limits),
      balances,
      limits,
      available: Math.max(0, limits - balances),
      highest: Math.max(...perCard.map((c) => c.used)),
      perCard,
    };
  },
  examples: [
    {
      title: 'Three cards',
      inputs: {
        cards: [
          { name: 'Rewards card', balance: 2400, limit: 6000 },
          { name: 'Travel card', balance: 900, limit: 9000 },
          { name: 'Store card', balance: 700, limit: 1000 },
        ],
      },
      outputs: {
        utilization: 25,
        payDown: 0,
        available: 12000,
        highest: 70,
        perCard: [
          { used: 40, toTarget: 600 },
          { used: 10, toTarget: 0 },
          { used: 70, toTarget: 400 },
        ],
      },
    },
    {
      title: 'Paying down to 10%',
      inputs: { cards: [{ name: 'Main card', balance: 4500, limit: 10000 }], target: 10 },
      outputs: { utilization: 45, payDown: 3500 },
    },
  ],
});

import { check, defineFormula, f, sum } from 'formulast';
import { amount, money, name, named, pct } from '../_shared/common';

const WEDDING = [
  { category: 'Venue and catering', share: 45 },
  { category: 'Photography and video', share: 12 },
  { category: 'Attire and beauty', share: 9 },
  { category: 'Flowers and decor', share: 9 },
  { category: 'Music and entertainment', share: 8 },
  { category: 'Planner', share: 6 },
  { category: 'Stationery', share: 3 },
  { category: 'Transportation', share: 3 },
  { category: 'Favors and extras', share: 5 },
];

export default defineFormula({
  title: 'Event budget',
  summary: 'Divides a wedding or event budget across categories and tracks what has been spent.',
  about:
    'A contingency is held back first, and the rest is split in proportion to the shares you give each category. Shares don’t have to total 100; they are scaled to fit. The starting split is a rough guide for a wedding, so rename categories and move weight toward what matters most to you. Record what you’ve committed in each category to see what remains. With a guest count, each line also shows its cost per guest.',
  tags: [
    'wedding budget',
    'budget breakdown',
    'party budget',
    'cost per guest',
    'event planning',
    'wedding',
    'how to split a wedding budget',
  ],
  equation:
    'spendable = budget × (1 − contingency)\nallocation = spendable × share ÷ Σ shares\nremaining = allocation − spent',
  chart: {
    type: 'bar',
    table: 'lines',
    x: 'category',
    y: ['allocated', 'spent'],
    title: 'Allocated and spent',
  },
  inputs: {
    budget: amount('Total budget', { min: 1, max: 1e10 }),
    guests: f.optional(f.integer({ label: 'Guests', min: 1, max: 1e6 })),
    contingency: f.percent({ label: 'Contingency', min: 0, max: 50, default: 5 }),
    categories: f.table({
      label: 'Categories',
      min: 1,
      max: 40,
      default: WEDDING.map((c) => ({ ...c, spent: 0 })),
      columns: {
        category: name('Category'),
        share: f.number({ label: 'Share', min: 0, max: 1000 }),
        spent: amount('Spent', { max: 1e10, default: 0 }),
      },
    }),
  },
  outputs: {
    remaining: money('Budget remaining'),
    perGuest: f.optional(money('Budget per guest')),
    reserve: money('Contingency'),
    spendable: money('Allocated to categories'),
    spent: money('Spent so far'),
    used: pct('Share of budget spent'),
    over: f.optional(f.integer({ label: 'Categories over budget' })),
    lines: f.table({
      label: 'By category',
      columns: {
        category: f.text({ label: 'Category' }),
        share: pct('Share'),
        allocated: money('Allocated'),
        spent: money('Spent'),
        left: money('Left'),
        perGuest: f.optional(money('Per guest')),
      },
    }),
  },
  compute: ({ budget, guests, contingency, categories }) => {
    const weight = sum(categories.map((c) => c.share));
    check(weight > 0, 'Give at least one category a share above zero.', 'categories');
    const reserve = (budget * contingency) / 100;
    const spendable = budget - reserve;
    const spent = sum(categories.map((c) => c.spent));
    const lines = categories.map((c, i) => {
      const allocated = (spendable * c.share) / weight;
      return {
        category: named(c.category, i, 'Category'),
        share: (c.share / weight) * 100,
        allocated,
        spent: c.spent,
        left: allocated - c.spent,
        perGuest: guests === null ? null : allocated / guests,
      };
    });
    const over = lines.filter((l) => l.left < -0.005).length;
    return {
      remaining: budget - spent,
      perGuest: guests === null ? null : budget / guests,
      reserve,
      spendable,
      spent,
      used: (spent / budget) * 100,
      over: over || null,
      lines,
    };
  },
  examples: [
    {
      title: '$30,000 wedding for 120 guests',
      inputs: {
        budget: 30000,
        guests: 120,
        categories: WEDDING.map((c, i) => ({ ...c, spent: [6000, 1500, 1800][i] ?? 0 })),
      },
      outputs: {
        remaining: 20700,
        spent: 9300,
        perGuest: 250,
        reserve: 1500,
        spendable: 28500,
        lines: [
          { allocated: 12825, perGuest: 106.875 },
          { allocated: 3420 },
          {},
          {},
          {},
          {},
          {},
          {},
          { allocated: 1425 },
        ],
      },
    },
    {
      title: 'Company party with spending tracked',
      inputs: {
        budget: 10000,
        guests: 80,
        contingency: 10,
        categories: [
          { category: 'Food and drink', share: 3, spent: 6000 },
          { category: 'Venue', share: 2, spent: 2500 },
          { category: 'Entertainment', share: 1 },
        ],
      },
      outputs: {
        remaining: 1500,
        used: 85,
        over: 1,
        lines: [
          { allocated: 4500, left: -1500 },
          { allocated: 3000, left: 500 },
          { allocated: 1500 },
        ],
      },
    },
  ],
  refusals: [
    { inputs: { budget: 1000, categories: [{ category: 'A', share: 0 }] }, message: 'above zero' },
  ],
});

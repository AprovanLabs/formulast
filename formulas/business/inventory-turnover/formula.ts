import { check, defineFormula, f } from 'formulast';
import { amount, money, num, owed, times } from '../_shared/fields';

export default defineFormula({
  title: 'Inventory turnover',
  summary:
    'Measures how many times a business sells through its inventory and how long stock sits.',
  about:
    'Inventory turnover divides the cost of goods sold by average inventory. Days inventory outstanding restates it as the average time an item spends on the shelf. Faster turnover usually ties up less cash, though very high figures can mean stockouts. Use cost of goods sold rather than revenue, since inventory is carried at cost. For periods shorter than a year, set the number of days covered.',
  tags: [
    'inventory',
    'stock turnover',
    'days inventory outstanding',
    'dio',
    'days sales of inventory',
    'working capital',
    'accounting',
    'how fast does inventory sell',
  ],
  equation:
    'average inventory = (beginning + ending) ÷ 2\nturnover = cost of goods sold ÷ average inventory\ndays on hand = days in period ÷ turnover',
  inputs: {
    cogs: owed('Cost of goods sold'),
    begin: amount('Beginning inventory'),
    end: amount('Ending inventory'),
    days: f.integer({
      label: 'Days in the period',
      unit: 'days',
      min: 1,
      max: 3660,
      default: 365,
      advanced: true,
    }),
  },
  outputs: {
    turnover: times('Inventory turnover'),
    onHand: num('Days on hand', 1, 'days'),
    average: money('Average inventory'),
    annualized: times('Annualized turnover'),
  },
  compute: ({ cogs, begin, end, days }) => {
    const average = (begin + end) / 2;
    check(average >= 0.01, 'Average inventory must be above zero.', 'begin');
    const turnover = cogs / average;
    return { turnover, onHand: days / turnover, average, annualized: (turnover * 365) / days };
  },
  examples: [
    {
      title: 'Annual figures',
      inputs: { cogs: 730000, begin: 90000, end: 110000 },
      outputs: { turnover: 7.3, onHand: 50, average: 100000 },
    },
    {
      title: 'One quarter',
      inputs: { cogs: 180000, begin: 50000, end: 70000, days: 90 },
      outputs: { turnover: 3, onHand: 30, annualized: 12.16666667 },
    },
  ],
  refusals: [{ inputs: { cogs: 100, begin: 0, end: 0 }, message: 'above zero' }],
});

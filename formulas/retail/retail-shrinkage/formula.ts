import { defineFormula, f } from 'formulast';
import { amount, cash, positive } from '../_shared/fields';

export default defineFormula({
  title: 'Retail shrinkage',
  summary: 'Measures inventory lost between the books and a physical count, as a share of sales.',
  about:
    'Shrinkage is stock that the records say you have but a count can’t find. Theft, damage, supplier short shipments, and paperwork errors all contribute. Retailers usually report it at retail value as a percentage of net sales over the same period, so value the book and counted inventory the same way. If both are at retail, a markup converts the loss to cost. A count above the book figure is an overage and shows here as a negative loss.',
  tags: [
    'shrinkage',
    'retail shrink',
    'inventory shrinkage',
    'stock loss',
    'inventory shortage',
    'shrink rate',
    'book to physical',
  ],
  equation:
    'loss = book inventory − counted inventory\nshrinkage rate = loss ÷ net sales\nloss at cost = loss at retail × (1 − markup %)',
  inputs: {
    book: positive('Book inventory'),
    counted: amount('Counted inventory'),
    sales: positive('Net sales for the period'),
    markup: f.optional(
      f.percent({
        label: 'Markup on retail',
        min: 0,
        max: 99,
        help: 'Optional. Use when inventory is valued at retail, to see the loss at cost.',
      }),
    ),
    margin: f.optional(
      f.percent({
        label: 'Net profit margin',
        min: 0.1,
        max: 100,
        advanced: true,
        help: 'Optional. Shows the extra sales needed to earn the loss back.',
      }),
    ),
  },
  outputs: {
    rate: f.percent({ label: 'Shrinkage rate', decimals: 2 }),
    loss: cash('Inventory lost'),
    ofBook: f.percent({ label: 'Share of book inventory', decimals: 2 }),
    atCost: f.optional(cash('Loss at cost')),
    recover: f.optional(
      cash(
        'Extra sales to earn back the loss',
        'Based on the loss at cost when a markup is given.',
      ),
    ),
    status: f.text({ label: 'Result' }),
  },
  compute: ({ book, counted, sales, markup, margin }) => {
    const loss = book - counted;
    const atCost = markup === null ? null : loss * (1 - markup / 100);
    return {
      rate: (100 * loss) / sales,
      loss,
      ofBook: (100 * loss) / book,
      atCost,
      recover: margin === null || loss <= 0 ? null : (atCost ?? loss) / (margin / 100),
      status: loss > 0 ? 'Shortage' : loss < 0 ? 'Overage' : 'Count matches the books',
    };
  },
  examples: [
    {
      title: 'Annual store count',
      inputs: { book: 250000, counted: 238000, sales: 800000, markup: 40, margin: 4 },
      outputs: { rate: 1.5, loss: 12000, ofBook: 4.8, atCost: 7200, recover: 180000 },
    },
    {
      title: 'Small overage',
      inputs: { book: 50000, counted: 50500, sales: 200000 },
      outputs: { rate: -0.25, loss: -500, ofBook: -1, status: 'Overage' },
    },
  ],
});

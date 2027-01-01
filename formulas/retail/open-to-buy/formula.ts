import { defineFormula, f } from 'formulast';
import { amount, cash, extra } from '../_shared/fields';

export default defineFormula({
  title: 'Open-to-buy budget',
  summary:
    'Works out how much more merchandise a buyer can order this month and still hit the stock plan.',
  about:
    'Open-to-buy is the purchasing budget left for a period. Start with the stock the plan calls for, which is planned sales plus planned markdowns plus the stock wanted at the end of the month. Subtract what is on hand and what is already on order. Enter every amount at retail value; the markup then converts the answer to cost, which is what purchase orders are written in. A negative result means the department is overbought. Partway through a month, use the sales and markdowns still to come and the current stock.',
  tags: [
    'open to buy',
    'otb',
    'merchandise budget',
    'retail buying',
    'planned purchases',
    'overbought',
    'retail math',
  ],
  equation:
    'planned purchases = planned sales + planned markdowns + planned ending stock − opening stock\nopen-to-buy at retail = planned purchases − on order\nopen-to-buy at cost = open-to-buy at retail × (1 − markup %)',
  sources: [
    {
      title: 'Cotton Incorporated: Retail Math for Profit',
      url: 'https://cottonworks.com/wp-content/uploads/2024/10/CottonInc_RetailMath_FullBooklet.pdf',
    },
  ],
  inputs: {
    sales: amount('Planned sales'),
    markdowns: extra('Planned markdowns'),
    ending: amount('Planned ending stock'),
    opening: amount('Opening or current stock'),
    ordered: extra('On order', 'Orders due to arrive in this period.'),
    markup: f.optional(
      f.percent({
        label: 'Initial markup on retail',
        min: 0,
        max: 99,
        help: 'Optional. Converts the budget to cost.',
      }),
    ),
  },
  outputs: {
    retail: cash('Open-to-buy at retail'),
    atCost: f.optional(cash('Open-to-buy at cost')),
    status: f.text({ label: 'Position' }),
    purchases: cash('Planned purchases at retail'),
    needed: cash('Stock needed'),
    available: cash('Stock available'),
  },
  compute: ({ sales, markdowns, ending, opening, ordered, markup }) => {
    const needed = sales + markdowns + ending;
    const retail = needed - opening - ordered;
    return {
      retail,
      atCost: markup === null ? null : retail * (1 - markup / 100),
      status: retail > 0.005 ? 'Open to buy' : retail < -0.005 ? 'Overbought' : 'On plan',
      purchases: needed - opening,
      needed,
      available: opening + ordered,
    };
  },
  examples: [
    {
      title: 'Textbook month in thousands',
      inputs: {
        sales: 33750,
        markdowns: 5940,
        ending: 164250,
        opening: 149850,
        ordered: 25000,
        markup: 52.95,
      },
      outputs: { retail: 29090, purchases: 54090, atCost: 13686.845, status: 'Open to buy' },
    },
    {
      title: 'Overbought department',
      inputs: { sales: 120000, markdowns: 15000, ending: 200000, opening: 180000, ordered: 250000 },
      outputs: { retail: -95000, status: 'Overbought', atCost: null },
    },
  ],
});

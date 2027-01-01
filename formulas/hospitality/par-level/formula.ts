import { defineFormula, f, sum } from 'formulast';
import { amount, money, name, named, num, up } from '../_shared/common';

export default defineFormula({
  title: 'Par level',
  summary: 'Sets how much stock to hold between deliveries and how much of each item to order now.',
  about:
    'A par level is the stock a kitchen or bar wants on hand right after a delivery. It covers expected use until the next delivery plus a safety margin for busy days or late trucks. The order is whatever brings current stock back up to par. Use one unit per item throughout, such as cases, kegs, or kilograms. Raise the demand adjustment for a holiday week or a large booking. For perishables, check that the par won’t outlast shelf life.',
  tags: [
    'par stock',
    'inventory par',
    'order guide',
    'how much to order',
    'bar inventory',
    'kitchen inventory',
    'restaurant',
  ],
  equation:
    'par = weekly usage × (1 + demand change) × (1 + safety stock) ÷ deliveries per week\norder = max(0, par − on hand)',
  inputs: {
    items: f.table({
      label: 'Items',
      min: 1,
      max: 150,
      columns: {
        item: name('Item'),
        usage: f.number({ label: 'Used per week', min: 0, max: 1e7 }),
        onHand: f.number({ label: 'On hand', min: 0, max: 1e7, default: 0 }),
        cost: f.optional(amount('Unit cost', { max: 1e7 })),
      },
    }),
    deliveries: f.number({
      label: 'Deliveries per week',
      min: 0.25,
      max: 21,
      step: 0.5,
      default: 2,
    }),
    safety: f.percent({ label: 'Safety stock', min: 0, max: 300, default: 20 }),
    change: f.percent({ label: 'Expected change in demand', min: -100, max: 500, default: 0 }),
    whole: f.boolean({ label: 'Round up to whole units', default: true }),
  },
  outputs: {
    toOrder: f.integer({ label: 'Items to order' }),
    orderCost: f.optional(money('Order cost')),
    stockValue: f.optional(money('Value of stock at par')),
    cover: num('Days between deliveries', 1, 'days'),
    guide: f.table({
      label: 'Order guide',
      columns: {
        item: f.text({ label: 'Item' }),
        par: f.number({ label: 'Par' }),
        onHand: f.number({ label: 'On hand' }),
        order: f.number({ label: 'Order' }),
        cost: f.optional(money('Cost')),
      },
    }),
  },
  compute: ({ items, deliveries, safety, change, whole }) => {
    const k = ((1 + change / 100) * (1 + safety / 100)) / deliveries;
    const r = (x: number) => (whole ? Math.max(0, up(x)) : x);
    let value = 0;
    const guide = items.map((it, i) => {
      const par = r(it.usage * k);
      const order = r(Math.max(0, par - it.onHand));
      if (it.cost !== null) value += par * it.cost;
      return {
        item: named(it.item, i),
        par,
        onHand: it.onHand,
        order,
        cost: it.cost === null ? null : order * it.cost,
      };
    });
    const priced = items.some((it) => it.cost !== null);
    return {
      toOrder: guide.filter((g) => g.order > 0).length,
      orderCost: priced ? sum(guide.map((g) => g.cost ?? 0)) : null,
      stockValue: priced ? value : null,
      cover: 7 / deliveries,
      guide,
    };
  },
  examples: [
    {
      title: 'Bar order with two deliveries a week',
      inputs: {
        items: [
          { item: 'Lager kegs', usage: 20, onHand: 5, cost: 150 },
          { item: 'House vodka (bottles)', usage: 15, onHand: 4, cost: 18 },
          { item: 'Limes (cases)', usage: 3, onHand: 2, cost: 40 },
        ],
      },
      outputs: {
        toOrder: 2,
        orderCost: 1140,
        stockValue: 2042,
        cover: 3.5,
        guide: [
          { par: 12, order: 7 },
          { par: 9, order: 5 },
          { par: 2, order: 0 },
        ],
      },
    },
    {
      title: 'Eight cases a week, 25% safety',
      inputs: { items: [{ item: 'Tomatoes', usage: 8, onHand: 1 }], safety: 25 },
      outputs: { guide: [{ par: 5, order: 4 }], orderCost: null },
    },
    {
      title: 'Busy week, weighed stock',
      inputs: {
        items: [{ item: 'Flour (kg)', usage: 50, onHand: 12.5 }],
        deliveries: 1,
        safety: 10,
        change: 20,
        whole: false,
      },
      outputs: { guide: [{ par: 66, order: 53.5 }] },
    },
  ],
});

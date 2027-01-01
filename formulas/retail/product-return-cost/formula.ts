import { defineFormula, f } from 'formulast';
import { amount, cash, extra, pct, positive } from '../_shared/fields';

export default defineFormula({
  title: 'Product return cost',
  summary:
    'Estimates what returns cost per order and how much profit is left once they are counted.',
  about:
    'A returned order gives back its revenue but keeps its costs: the original shipping, the return label, handling, and any value the item has lost. This averages kept and returned orders to show the profit you can expect from each order placed. Recovery is the share of the item’s cost you get back by reselling or salvaging it. The model assumes the price is refunded in full apart from any restocking fee, and that outbound shipping is a cost you bear.',
  tags: [
    'return cost',
    'cost of returns',
    'return rate',
    'reverse logistics',
    'refunds',
    'ecommerce returns',
    'restocking',
  ],
  equation:
    'profit on a kept order = price − cost − outbound shipping\nloss on a return = outbound + return shipping + handling + cost × (1 − recovery) − restocking fee\nexpected profit = (1 − return rate) × profit − return rate × loss',
  inputs: {
    price: positive('Selling price'),
    cost: amount('Product cost'),
    rate: f.percent({ label: 'Return rate', min: 0, max: 100 }),
    outbound: extra('Outbound shipping and fulfillment'),
    inbound: extra('Return shipping'),
    handling: extra(
      'Handling per return',
      'Inspection, repacking, support, and fees you don’t get back.',
    ),
    recovery: f.percent({
      label: 'Product cost recovered',
      min: 0,
      max: 100,
      default: 100,
      help: '100% if every return goes back on the shelf as new.',
    }),
    restock: f.percent({
      label: 'Restocking fee kept',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
      help: 'Share of the price withheld from the refund.',
    }),
    orders: f.optional(
      f.integer({ label: 'Orders in the period', min: 1, max: 1e10, advanced: true }),
    ),
  },
  outputs: {
    after: cash('Expected profit per order'),
    before: cash('Profit per order without returns'),
    impact: cash('Cost of returns per order placed'),
    perReturn: cash('Net loss on each return'),
    marginAfter: pct('Margin after returns'),
    maxRate: f.optional(pct('Break-even return rate')),
    total: f.optional(cash('Cost of returns over the period')),
  },
  compute: (i) => {
    const r = i.rate / 100;
    const before = i.price - i.cost - i.outbound;
    const perReturn =
      i.outbound +
      i.inbound +
      i.handling +
      i.cost * (1 - i.recovery / 100) -
      (i.price * i.restock) / 100;
    const after = (1 - r) * before - r * perReturn;
    const swing = before + perReturn;
    return {
      after,
      before,
      impact: before - after,
      perReturn,
      marginAfter: (100 * after) / i.price,
      maxRate: before > 0 && perReturn > 0 ? (100 * before) / swing : null,
      total: i.orders === null ? null : (before - after) * i.orders,
    };
  },
  examples: [
    {
      title: 'Online apparel order',
      inputs: {
        price: 60,
        cost: 24,
        outbound: 7,
        rate: 20,
        inbound: 8,
        handling: 4,
        recovery: 80,
        orders: 1000,
      },
      outputs: {
        after: 18.44,
        before: 29,
        perReturn: 23.8,
        impact: 10.56,
        marginAfter: 30.73333333,
        maxRate: 54.92424242,
        total: 10560,
      },
    },
    {
      title: 'Electronics with a restocking fee',
      inputs: {
        price: 150,
        cost: 90,
        outbound: 10,
        rate: 10,
        inbound: 15,
        handling: 10,
        recovery: 50,
        restock: 15,
      },
      outputs: { after: 39.25, before: 50, perReturn: 57.5, impact: 10.75, maxRate: 46.51162791 },
    },
  ],
});

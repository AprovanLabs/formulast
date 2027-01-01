import { check, defineFormula, f, sum } from 'formulast';
import { amount, money } from '../_shared/fields';

type Lot = { name: string; units: number; cost: number };

/** Units taken from each lot, in the order given, until `sold` units are covered. */
function draw(lots: Lot[], sold: number): number[] {
  let left = sold;
  return lots.map((l) => {
    const take = Math.min(l.units, left);
    left -= take;
    return take;
  });
}

const NAMES = { fifo: 'FIFO', lifo: 'LIFO', average: 'Weighted average' };
const units = (label: string) => f.number({ label });

export default defineFormula({
  title: 'Inventory costing',
  summary:
    'Compares cost of goods sold and ending inventory under FIFO, LIFO, and weighted average.',
  about:
    'When the same item was bought at different prices, a costing method decides which costs go to the units sold and which stay in inventory. FIFO charges the oldest costs first, LIFO the newest, and weighted average spreads one average cost over every unit. List beginning inventory first and then purchases in date order. This uses the periodic method, which pools the whole period before costing any sale. A perpetual system that costs each sale as it happens gives the same FIFO result but can differ for LIFO and average cost. LIFO is allowed under US GAAP and barred under IFRS.',
  tags: [
    'fifo',
    'lifo',
    'weighted average cost',
    'cost of goods sold',
    'cogs',
    'ending inventory',
    'inventory valuation',
    'periodic inventory',
    'accounting',
    'how to calculate cogs',
  ],
  equation:
    'goods available = Σ units × unit cost\nFIFO cost of goods sold = cost of the oldest units sold\nLIFO cost of goods sold = cost of the newest units sold\naverage unit cost = goods available ÷ units available\naverage cost of goods sold = units sold × average unit cost\nending inventory = goods available − cost of goods sold',
  sources: [
    {
      title: 'OpenStax, Principles of Accounting, Volume 1, 10.2: The periodic method',
      url: 'https://openstax.org/books/principles-financial-accounting/pages/10-2-calculate-the-cost-of-goods-sold-and-ending-inventory-using-the-periodic-method',
    },
    {
      title: 'IFRS Foundation, IAS 2 Inventories',
      url: 'https://www.ifrs.org/issued-standards/list-of-standards/ias-2-inventories/',
    },
  ],
  inputs: {
    lots: f.table({
      label: 'Inventory lots, oldest first',
      help: 'Start with beginning inventory, then add each purchase in date order.',
      min: 1,
      max: 100,
      columns: {
        name: f.text({ label: 'Lot', maxLength: 60, default: '' }),
        units: f.number({ label: 'Units', min: 0.001, max: 1e9 }),
        cost: f.money({ label: 'Unit cost', min: 0, max: 1e7 }),
      },
    }),
    sold: f.number({ label: 'Units sold in the period', min: 0, max: 1e11 }),
    method: f.choice({ label: 'Method to show first', options: NAMES, default: 'fifo' }),
    revenue: f.optional(
      amount('Sales revenue for the period', 'Adds gross profit for each method.'),
    ),
  },
  outputs: {
    cogs: f.money({
      label: 'FIFO cost of goods sold',
      follows: {
        method: {
          lifo: { label: 'LIFO cost of goods sold' },
          average: { label: 'Average cost of goods sold' },
        },
      },
    }),
    ending: f.money({
      label: 'FIFO ending inventory',
      follows: {
        method: {
          lifo: { label: 'LIFO ending inventory' },
          average: { label: 'Average ending inventory' },
        },
      },
    }),
    grossProfit: f.optional(money('Gross profit')),
    available: money('Cost of goods available'),
    averageCost: money('Weighted average unit cost'),
    unitsLeft: units('Units left in inventory'),
    gap: money(
      'FIFO minus LIFO ending inventory',
      'Positive when costs rose over the period. Also how much higher FIFO gross profit is.',
    ),
    comparison: f.table({
      label: 'All three methods',
      columns: {
        name: f.text({ label: 'Method' }),
        sold: money('Cost of goods sold'),
        left: money('Ending inventory'),
        profit: f.optional(money('Gross profit')),
      },
    }),
    layers: f.table({
      label: 'Units by lot',
      columns: {
        lot: f.text({ label: 'Lot' }),
        cost: money('Unit cost'),
        fifoSold: units('FIFO sold'),
        fifoLeft: units('FIFO left'),
        lifoSold: units('LIFO sold'),
        lifoLeft: units('LIFO left'),
      },
    }),
  },
  compute: ({ lots, sold, method, revenue }) => {
    const total = sum(lots.map((l) => l.units));
    const dust = total * 1e-12;
    check(
      sold <= total + dust,
      'Units sold exceed the units available. Add more lots or lower the units sold.',
      'sold',
    );
    const used = Math.min(sold, total);
    const clean = (x: number) => (Math.abs(x) <= dust ? 0 : x);
    const available = sum(lots.map((l) => l.units * l.cost));
    const averageCost = available / total;
    const fifo = draw(lots, used);
    const lifo = draw(lots.slice().reverse(), used).reverse();
    const cost = (taken: number[]) => sum(taken.map((u, i) => u * lots[i].cost));
    const rest = (taken: number[]) =>
      sum(taken.map((u, i) => clean(lots[i].units - u) * lots[i].cost));
    const unitsLeft = clean(total - used);
    const all = {
      fifo: { sold: cost(fifo), left: rest(fifo) },
      lifo: { sold: cost(lifo), left: rest(lifo) },
      average: { sold: used * averageCost, left: unitsLeft * averageCost },
    };
    const profit = (c: number) => (revenue === null ? null : revenue - c);
    return {
      cogs: all[method].sold,
      ending: all[method].left,
      grossProfit: profit(all[method].sold),
      available,
      averageCost,
      unitsLeft,
      gap: all.fifo.left - all.lifo.left,
      comparison: (['fifo', 'lifo', 'average'] as const).map((m) => ({
        name: NAMES[m],
        ...all[m],
        profit: profit(all[m].sold),
      })),
      layers: lots.map((l, i) => ({
        lot: l.name.trim() || `Lot ${i + 1}`,
        cost: l.cost,
        fifoSold: fifo[i],
        fifoLeft: clean(l.units - fifo[i]),
        lifoSold: lifo[i],
        lifoLeft: clean(l.units - lifo[i]),
      })),
    };
  },
  examples: [
    {
      title: 'Rising costs (OpenStax)',
      inputs: {
        lots: [
          { name: 'July 1 opening', units: 150, cost: 21 },
          { name: 'July 10', units: 225, cost: 27 },
          { name: 'July 25', units: 210, cost: 33 },
        ],
        sold: 300,
        method: 'fifo',
        revenue: 11340,
      },
      outputs: {
        cogs: 7200,
        ending: 8955,
        grossProfit: 4140,
        available: 16155,
        averageCost: 27.61538462,
        unitsLeft: 285,
        gap: 2160,
        comparison: [
          { sold: 7200, left: 8955, profit: 4140 },
          { sold: 9360, left: 6795, profit: 1980 },
          { sold: 8284.61538462, left: 7870.38461538, profit: 3055.38461538 },
        ],
        layers: [
          { fifoSold: 150, lifoLeft: 150 },
          { fifoLeft: 75, lifoSold: 90 },
          { fifoLeft: 210, lifoSold: 210 },
        ],
      },
    },
    {
      title: 'Falling costs under LIFO',
      inputs: {
        lots: [
          { name: 'Opening', units: 400, cost: 12.5 },
          { name: 'Spring order', units: 600, cost: 11 },
          { name: 'Summer order', units: 500, cost: 10 },
        ],
        sold: 900,
        method: 'lifo',
        revenue: 18000,
      },
      outputs: {
        cogs: 9400,
        ending: 7200,
        grossProfit: 8600,
        gap: -1100,
        comparison: [
          { sold: 10500, left: 6100 },
          { sold: 9400, left: 7200 },
          { sold: 9960, left: 6640 },
        ],
      },
    },
    {
      title: 'Weighted average',
      inputs: {
        lots: [
          { units: 400, cost: 12.5 },
          { units: 600, cost: 11 },
          { units: 500, cost: 10 },
        ],
        sold: 900,
        method: 'average',
      },
      outputs: { cogs: 9960, ending: 6640, grossProfit: null, averageCost: 11.06666667 },
    },
    {
      title: 'Everything sold',
      inputs: {
        lots: [
          { units: 50, cost: 4 },
          { units: 50, cost: 6 },
        ],
        sold: 100,
      },
      outputs: { cogs: 500, ending: 0, unitsLeft: 0, gap: 0 },
    },
  ],
  refusals: [
    { inputs: { lots: [{ units: 10, cost: 5 }], sold: 11 }, message: 'exceed the units available' },
  ],
});

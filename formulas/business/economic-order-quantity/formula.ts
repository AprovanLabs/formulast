import { defineFormula, f } from 'formulast';
import { money, num } from '../_shared/fields';

export default defineFormula({
  title: 'Economic order quantity',
  summary:
    'Finds the order size that minimizes the combined cost of ordering and holding inventory.',
  about:
    'The economic order quantity (EOQ) balances two costs: ordering often runs up ordering fees, while ordering in bulk runs up storage and financing costs. At the optimum the two yearly costs are equal. The model assumes steady demand, a fixed cost per order, and no quantity discounts. Total cost is fairly flat near the optimum, so rounding to a convenient pack size costs little.',
  tags: [
    'eoq',
    'order quantity',
    'inventory',
    'wilson formula',
    'holding cost',
    'supply chain',
    'operations',
    'lot size',
    'how much should i order',
  ],
  equation:
    'EOQ = √(2 × D × S ÷ H)\nD = annual demand, S = cost per order, H = holding cost per unit per year\ntotal cost = D ÷ Q × S + Q ÷ 2 × H',
  sources: [{ title: 'Ford W. Harris, “How Many Parts to Make at Once”, Factory (1913)' }],
  inputs: {
    demand: f.number({ label: 'Annual demand', unit: 'units', min: 1, max: 1e10 }),
    orderCost: f.money({ label: 'Cost per order', min: 0.01, max: 1e8 }),
    holding: f.money({ label: 'Holding cost per unit per year', min: 0.01, max: 1e8 }),
    days: f.integer({
      label: 'Working days per year',
      unit: 'days',
      min: 1,
      max: 366,
      default: 365,
      advanced: true,
    }),
  },
  outputs: {
    eoq: num('Economic order quantity', 0, 'units'),
    orders: num('Orders per year', 1),
    interval: num('Time between orders', 1, 'days'),
    total: money('Annual ordering and holding cost'),
    average: num('Average inventory', 0, 'units'),
    curve: f.table({
      label: 'Cost by order size',
      columns: {
        size: num('Order size', 0, 'units'),
        ordering: money('Ordering'),
        carrying: money('Holding'),
        sum: money('Total'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'curve',
    x: 'size',
    y: ['sum', 'ordering', 'carrying'],
    title: 'Annual cost by order size',
  },
  compute: ({ demand, orderCost, holding, days }) => {
    const eoq = Math.sqrt((2 * demand * orderCost) / holding);
    const orders = demand / eoq;
    const curve = Array.from({ length: 23 }, (_, i) => {
      const size = eoq * (0.3 + i * 0.1);
      const ordering = (demand / size) * orderCost;
      const carrying = (size / 2) * holding;
      return { size, ordering, carrying, sum: ordering + carrying };
    });
    return { eoq, orders, interval: days / orders, total: eoq * holding, average: eoq / 2, curve };
  },
  examples: [
    {
      title: 'Retail stock',
      inputs: { demand: 12000, orderCost: 75, holding: 4 },
      outputs: { eoq: 670.8204021, orders: 17.88854358, interval: 20.40412056, total: 2683.281573 },
      tolerance: 0.01,
    },
    {
      title: 'Classic example',
      inputs: { demand: 1000, orderCost: 10, holding: 0.5, days: 250 },
      outputs: { eoq: 200, orders: 5, interval: 50, total: 100 },
    },
  ],
});

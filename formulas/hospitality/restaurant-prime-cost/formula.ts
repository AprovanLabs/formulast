import { check, defineFormula, f } from 'formulast';
import { amount, extra, money, pct } from '../_shared/common';

const opt = (label: string, help?: string) => f.optional(amount(label, { help }));

export default defineFormula({
  title: 'Restaurant prime cost',
  summary:
    'Finds a restaurant’s cost of goods, labor, and prime cost as shares of sales, using opening and closing inventory.',
  about:
    'Cost of goods sold is opening inventory plus purchases less closing inventory. Prime cost adds total labor, including wages, payroll taxes, and benefits, and is the largest controllable expense in most restaurants. Many operators aim to keep it near 60% of sales, though the right target depends on the concept. Split out beverage figures to see food and beverage cost separately; food cost is then measured against food sales. Beverage sales need their beverage costs alongside. Count inventory the same way at both ends of the period and use net sales after discounts.',
  tags: [
    'prime cost',
    'food cost percentage',
    'labor cost percentage',
    'cost of goods sold',
    'beverage cost',
    'restaurant',
    'what is my food cost',
  ],
  equation:
    'COGS = opening inventory + purchases − closing inventory\nprime cost = COGS + labor\npercentage = cost ÷ sales',
  sources: [{ title: 'Dopson, Hayes, and Miller, Food and Beverage Cost Control' }],
  inputs: {
    sales: amount('Food sales', {
      min: 1,
      help: 'Or total sales if you don’t split out beverages.',
    }),
    opening: amount('Opening food inventory'),
    purchases: amount('Food purchases'),
    closing: amount('Closing food inventory'),
    labor: amount('Total labor cost', { help: 'Wages, payroll taxes, and benefits.' }),
    bevSales: opt('Beverage sales', 'Leave blank if beverages are in the figures above.'),
    bevOpening: extra('Opening beverage inventory'),
    bevPurchases: extra('Beverage purchases'),
    bevClosing: extra('Closing beverage inventory'),
    target: f.percent({ label: 'Target prime cost', min: 1, max: 100, default: 60 }),
  },
  outputs: {
    prime: pct('Prime cost'),
    food: pct('Food cost'),
    beverage: f.optional(pct('Beverage cost')),
    cogsPct: pct('Cost of goods'),
    laborPct: pct('Labor cost'),
    primeCost: money('Prime cost amount'),
    cogs: money('Cost of goods sold'),
    gross: money('Gross profit'),
    after: money('Left after prime cost'),
    gap: money('Over target', 'Negative when under target.'),
  },
  compute: (i) => {
    const foodCogs = i.opening + i.purchases - i.closing;
    check(
      foodCogs >= 0,
      'Closing inventory can’t exceed opening inventory plus purchases.',
      'closing',
    );
    const bevCogs = i.bevOpening + i.bevPurchases - i.bevClosing;
    check(
      bevCogs >= 0,
      'Closing beverage inventory can’t exceed opening inventory plus purchases.',
      'bevClosing',
    );
    check(
      i.bevSales !== null || bevCogs === 0,
      'Enter beverage sales to go with the beverage costs.',
      'bevSales',
    );
    check(
      !i.bevSales || bevCogs > 0,
      'Enter the beverage inventory and purchases that go with the beverage sales.',
      'bevPurchases',
    );
    const sales = i.sales + (i.bevSales ?? 0);
    const cogs = foodCogs + bevCogs;
    const primeCost = cogs + i.labor;
    const of = (x: number, base = sales) => (x / base) * 100;
    return {
      prime: of(primeCost),
      food: of(foodCogs, i.sales),
      beverage: i.bevSales ? of(bevCogs, i.bevSales) : null,
      cogsPct: of(cogs),
      laborPct: of(i.labor),
      primeCost,
      cogs,
      gross: sales - cogs,
      after: sales - primeCost,
      gap: primeCost - (sales * i.target) / 100,
    };
  },
  examples: [
    {
      title: 'One month at a bistro',
      inputs: {
        sales: 80000,
        opening: 9000,
        purchases: 26000,
        closing: 11000,
        labor: 31000,
        bevSales: 20000,
        bevOpening: 6000,
        bevPurchases: 5000,
        bevClosing: 6600,
      },
      outputs: {
        prime: 59.4,
        food: 30,
        beverage: 22,
        cogsPct: 28.4,
        laborPct: 31,
        primeCost: 59400,
        gross: 71600,
        gap: -600,
      },
    },
    {
      title: 'A week at a café',
      inputs: {
        sales: 12000,
        opening: 2500,
        purchases: 4200,
        closing: 2800,
        labor: 4300,
        target: 65,
      },
      outputs: { prime: 68.333333, food: 32.5, cogs: 3900, gap: 400, beverage: null },
    },
  ],
  refusals: [
    {
      inputs: { sales: 1000, opening: 100, purchases: 100, closing: 300, labor: 300 },
      message: 'Closing inventory',
    },
    {
      inputs: {
        sales: 80000,
        opening: 9000,
        purchases: 26000,
        closing: 11000,
        labor: 31000,
        bevSales: 20000,
      },
      message: 'beverage inventory and purchases',
    },
  ],
});

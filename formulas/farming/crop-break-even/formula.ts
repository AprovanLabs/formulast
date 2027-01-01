import { defineFormula, f } from 'formulast';

const STEPS = [-20, -10, 0, 10, 20];

export default defineFormula({
  title: 'Crop break-even',
  summary: 'Finds the price and yield a crop needs to cover its costs, from a per-acre budget.',
  about:
    'Splits an enterprise budget into variable costs, such as seed, fertilizer, and fuel, and fixed costs, such as land and machinery ownership. Covering variable costs is the test for planting this season; covering all costs is the test over the long run. Yield can be in bushels, hundredweight, tons, or any other unit, with the price per that unit, and the budget can be per acre or per hectare. Other income, such as straw sales or program payments, lowers the bar. Costs are treated as fixed per acre whatever the yield.',
  tags: [
    'break even',
    'breakeven price',
    'breakeven yield',
    'enterprise budget',
    'cost of production',
    'farm economics',
    'crops',
    'what price do i need',
  ],
  equation:
    'break-even price = (costs − other income) ÷ yield\nbreak-even yield = (costs − other income) ÷ price\nnet return = price × yield + other income − costs',
  sources: [
    {
      title: 'University of Maryland: Enterprise Budgets in Farm Management',
      url: 'https://arec.umd.edu/sites/arec.umd.edu/files/files/documents/Archive/Enterprise%20Budgets%20in%20Farm%20Management_0.pdf',
    },
    {
      title:
        'University of Arkansas FSA88: Leveraging Enterprise Budgets to Calculate Breakeven Points',
      url: 'https://www.uaex.uada.edu/publications/PDF/FSA88.pdf',
    },
  ],
  inputs: {
    variable: f.money({ label: 'Variable costs per acre', min: 0, max: 1e6 }),
    fixed: f.money({
      label: 'Fixed costs per acre',
      min: 0,
      max: 1e6,
      default: 0,
      help: 'Land, machinery ownership, and overhead.',
    }),
    expected: f.number({
      label: 'Expected yield per acre',
      min: 0.01,
      max: 1e7,
      help: 'In bushels, tons, or whatever unit you sell in.',
    }),
    price: f.money({ label: 'Expected price per unit', min: 0.01, max: 1e6 }),
    income: f.money({
      label: 'Other income per acre',
      min: 0,
      max: 1e6,
      default: 0,
      advanced: true,
    }),
    area: f.optional(
      f.number({
        label: 'Area planted',
        min: 0.1,
        max: 1e7,
        help: 'Optional. Gives the net return for the whole crop.',
      }),
    ),
  },
  outputs: {
    bePrice: f.money({ label: 'Break-even price' }),
    beYield: f.number({ label: 'Break-even yield per acre', decimals: 1 }),
    net: f.money({ label: 'Net return per acre' }),
    totalNet: f.optional(f.money({ label: 'Net return for the whole crop' })),
    varPrice: f.money({ label: 'Price to cover variable costs' }),
    varYield: f.number({ label: 'Yield to cover variable costs', decimals: 1 }),
    overVar: f.money({ label: 'Return over variable costs' }),
    revenue: f.money({ label: 'Revenue per acre' }),
    totalCost: f.money({ label: 'Total cost per acre' }),
    grid: f.table({
      label: 'Net return per acre if price or yield moves',
      columns: {
        change: f.text({ label: 'Yield' }),
        low: f.money({ label: 'Price −10%' }),
        mid: f.money({ label: 'Expected price' }),
        high: f.money({ label: 'Price +10%' }),
      },
    }),
  },
  compute: ({ variable, fixed, expected, price, income, area }) => {
    const totalCost = variable + fixed;
    const revenue = expected * price + income;
    const needAll = Math.max(0, totalCost - income);
    const needVar = Math.max(0, variable - income);
    const net = revenue - totalCost;
    return {
      bePrice: needAll / expected,
      beYield: needAll / price,
      net,
      totalNet: area === null ? null : net * area,
      varPrice: needVar / expected,
      varYield: needVar / price,
      overVar: revenue - variable,
      revenue,
      totalCost,
      grid: STEPS.map((s) => {
        const sales = expected * (1 + s / 100) * price;
        const at = (k: number) => sales * k + income - totalCost;
        return {
          change: s === 0 ? 'Expected' : `${s > 0 ? '+' : '−'}${Math.abs(s)}%`,
          low: at(0.9),
          mid: at(1),
          high: at(1.1),
        };
      }),
    };
  },
  examples: [
    {
      title: 'Corn budget',
      inputs: { variable: 520, fixed: 330, expected: 200, price: 4.5, area: 500 },
      outputs: {
        bePrice: 4.25,
        beYield: 188.8888889,
        varPrice: 2.6,
        varYield: 115.5555556,
        totalCost: 850,
        revenue: 900,
        overVar: 380,
        net: 50,
        totalNet: 25000,
      },
    },
    {
      title: 'Dryland wheat below break-even',
      inputs: { variable: 296.4, fixed: 65.52, expected: 40, price: 7.5 },
      outputs: { bePrice: 9.048, varPrice: 7.41, net: -61.92, overVar: 3.6, beYield: 48.256 },
    },
    {
      title: 'Published corn example',
      inputs: { variable: 206.41, fixed: 90, expected: 125, price: 2.75 },
      outputs: { bePrice: 2.37, beYield: 107.8, varPrice: 1.65, varYield: 75.1 },
      tolerance: 0.05,
    },
    {
      title: 'Soybeans with other income',
      inputs: { variable: 492, expected: 55, price: 11.84, income: 20 },
      outputs: {
        bePrice: 8.581818182,
        beYield: 39.86486486,
        varPrice: 8.581818182,
        varYield: 39.86486486,
        totalCost: 492,
        revenue: 671.2,
        overVar: 179.2,
        net: 179.2,
      },
    },
  ],
});

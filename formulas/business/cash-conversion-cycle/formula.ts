import { defineFormula, f } from 'formulast';
import { amount, money, num, owed } from '../_shared/fields';

export default defineFormula({
  title: 'Cash conversion cycle',
  summary: 'Counts the days between paying suppliers and collecting cash from customers.',
  about:
    'The cash conversion cycle adds the days inventory sits unsold to the days customers take to pay, then subtracts the days the business takes to pay suppliers. A shorter cycle frees up cash, and a negative one means customers pay before suppliers are paid. Average balances over the period work best. Receivable days use revenue; inventory and payable days use cost of goods sold.',
  tags: [
    'ccc',
    'working capital',
    'dso',
    'dio',
    'dpo',
    'days sales outstanding',
    'days payable outstanding',
    'liquidity',
    'cash flow',
  ],
  equation:
    'DIO = inventory ÷ COGS × days\nDSO = receivables ÷ revenue × days\nDPO = payables ÷ COGS × days\ncash conversion cycle = DIO + DSO − DPO',
  inputs: {
    revenue: owed('Revenue'),
    cogs: owed('Cost of goods sold'),
    inventory: amount('Average inventory'),
    receivables: amount('Average receivables'),
    payables: amount('Average payables'),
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
    cycle: num('Cash conversion cycle', 1, 'days'),
    dio: num('Days inventory outstanding', 1, 'days'),
    dso: num('Days sales outstanding', 1, 'days'),
    dpo: num('Days payables outstanding', 1, 'days'),
    operating: num('Operating cycle', 1, 'days'),
    tiedUp: money('Cash tied up in working capital'),
    parts: f.table({
      label: 'Components',
      columns: { part: f.text({ label: 'Component' }), length: num('Days', 1, 'days') },
    }),
  },
  chart: {
    type: 'bar',
    table: 'parts',
    x: 'part',
    y: ['length'],
    title: 'What makes up the cycle',
  },
  compute: ({ revenue, cogs, inventory, receivables, payables, days }) => {
    const dio = (inventory / cogs) * days;
    const dso = (receivables / revenue) * days;
    const dpo = (payables / cogs) * days;
    const cycle = dio + dso - dpo;
    return {
      cycle,
      dio,
      dso,
      dpo,
      operating: dio + dso,
      tiedUp: inventory + receivables - payables,
      parts: [
        { part: 'Inventory', length: dio },
        { part: 'Receivables', length: dso },
        { part: 'Payables', length: -dpo },
        { part: 'Net cycle', length: cycle },
      ],
    };
  },
  examples: [
    {
      title: 'Distributor',
      inputs: {
        revenue: 3650000,
        cogs: 2190000,
        inventory: 360000,
        receivables: 400000,
        payables: 180000,
      },
      outputs: { dio: 60, dso: 40, dpo: 30, cycle: 70, operating: 100, tiedUp: 580000 },
    },
    {
      title: 'Negative cycle',
      inputs: {
        revenue: 1000000,
        cogs: 600000,
        inventory: 60000,
        receivables: 10000,
        payables: 120000,
        days: 360,
      },
      outputs: { dio: 36, dso: 3.6, dpo: 72, cycle: -32.4 },
    },
  ],
});

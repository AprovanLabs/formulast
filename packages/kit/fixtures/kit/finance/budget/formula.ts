import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Budget flows',
  summary: 'Shows where a monthly budget goes.',
  about: 'A fixture for tests. It draws flow, waterfall, and treemap views of one budget.',
  tags: ['budget', 'sankey'],
  inputs: {
    salary: f.money({ label: 'Salary', min: 0, max: 1e6, default: 5000 }),
    side: f.money({ label: 'Side income', min: 0, max: 1e6, default: 800 }),
    costs: f.table({
      label: 'Costs',
      min: 1,
      max: 20,
      columns: {
        item: f.text({ label: 'Item' }),
        kind: f.choice({
          label: 'Kind',
          options: { home: 'Home', living: 'Living', fun: 'Fun' },
        }),
        amount: f.money({ label: 'Amount', min: 0, max: 1e6 }),
      },
    }),
  },
  outputs: {
    left: f.money({ label: 'Left over' }),
    flows: f.table({
      label: 'Flows',
      columns: {
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
        amount: f.money({ label: 'Amount' }),
      },
    }),
    bridge: f.hidden(
      f.table({
        label: 'Bridge',
        columns: {
          item: f.text({ label: 'Item' }),
          amount: f.optional(f.money({ label: 'Amount' })),
          total: f.boolean({ label: 'Total' }),
        },
      }),
    ),
    shares: f.hidden(
      f.table({
        label: 'Shares',
        columns: {
          item: f.text({ label: 'Item' }),
          kind: f.text({ label: 'Kind' }),
          amount: f.money({ label: 'Amount' }),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'flow',
      table: 'flows',
      title: 'Where it goes',
      from: 'from',
      to: 'to',
      value: 'amount',
    },
    {
      type: 'waterfall',
      table: 'bridge',
      title: 'From income to savings',
      x: 'item',
      y: 'amount',
      total: 'total',
    },
    {
      type: 'treemap',
      table: 'shares',
      title: 'Spending',
      label: 'item',
      value: 'amount',
      group: 'kind',
    },
  ],
  compute: ({ salary, side, costs }) => {
    const income = salary + side;
    const left = income - costs.reduce((t, c) => t + c.amount, 0);
    const kinds: Record<string, string> = { home: 'Home', living: 'Living', fun: 'Fun' };
    const flows = [
      { from: 'Salary', to: 'Budget', amount: salary },
      { from: 'Side income', to: 'Budget', amount: side },
    ];
    for (const k of Object.keys(kinds)) {
      const mine = costs.filter((c) => c.kind === k);
      flows.push({ from: 'Budget', to: kinds[k], amount: mine.reduce((t, c) => t + c.amount, 0) });
      for (const c of mine) flows.push({ from: kinds[k], to: `${c.item}`, amount: c.amount });
    }
    if (left > 0) flows.push({ from: 'Budget', to: 'Savings', amount: left });
    return {
      left,
      flows,
      bridge: [
        { item: 'Income', amount: income, total: true },
        ...costs.map((c) => ({ item: c.item, amount: -c.amount, total: false })),
        { item: 'Left', amount: null, total: true },
      ],
      shares: costs.map((c) => ({ item: c.item, kind: kinds[c.kind], amount: c.amount })),
    };
  },
  examples: [
    {
      title: 'Typical month',
      inputs: {
        costs: [
          { item: 'Rent', kind: 'home', amount: 1800 },
          { item: 'Power', kind: 'home', amount: 200 },
          { item: 'Groceries', kind: 'living', amount: 600 },
          { item: 'Transport', kind: 'living', amount: 300 },
          { item: 'Travel', kind: 'fun', amount: 400 },
        ],
      },
      outputs: { left: 2500 },
    },
    {
      title: 'One cost',
      inputs: { side: 0, costs: [{ item: 'Rent', kind: 'home', amount: 1000 }] },
      outputs: { left: 4000 },
    },
  ],
});

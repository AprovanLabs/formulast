import { check, defineFormula, f, sum } from 'formulast';

export default defineFormula({
  title: 'Who owes whom for shared expenses?',
  summary: 'Splits group expenses and lists a short set of payments that settles everyone up.',
  about:
    'For trips, shared homes, and group dinners. Name everyone in the group, then list what each person paid for. An expense is shared equally by the whole group unless you name the people it was for. Balances are settled by matching whoever owes the most with whoever is owed the most, which needs fewer payments than there are people. Amounts are settled to the cent.',
  tags: [
    'split expenses',
    'who owes whom',
    'settle up',
    'group expenses',
    'splitwise',
    'roommates',
    'shared costs',
    'iou',
  ],
  equation:
    'balance = paid − share of expenses\nEach payment moves money from the largest debtor to the largest creditor.',
  inputs: {
    people: f.list({
      label: 'People',
      of: f.text({ label: 'Name', maxLength: 40 }),
      min: 2,
      max: 30,
      help: 'One name per line, including anyone who paid nothing.',
    }),
    expenses: f.table({
      label: 'Expenses',
      min: 1,
      max: 100,
      help: 'Leave “Shared by” empty to split among everyone, or list names separated by commas.',
      columns: {
        what: f.text({ label: 'Expense', maxLength: 60 }),
        payer: f.text({ label: 'Paid by', maxLength: 40 }),
        amount: f.money({ label: 'Amount', min: 0, max: 1e8 }),
        sharedBy: f.text({ label: 'Shared by', maxLength: 400 }),
      },
    }),
  },
  outputs: {
    total: f.money({ label: 'Total spent' }),
    summary: f.text({ label: 'To settle up' }),
    payments: f.table({
      label: 'Payments',
      columns: {
        from: f.text({ label: 'From' }),
        to: f.text({ label: 'To' }),
        amount: f.money({ label: 'Amount' }),
      },
    }),
    balances: f.table({
      label: 'Balances',
      columns: {
        name: f.text({ label: 'Person' }),
        paid: f.money({ label: 'Paid' }),
        share: f.money({ label: 'Share' }),
        balance: f.money({ label: 'Owed (+) or owes (−)' }),
      },
    }),
  },
  compute: ({ people, expenses }) => {
    const names = people.map((p) => p.trim());
    const index = new Map<string, number>();
    names.forEach((n, i) => {
      check(n && !n.includes(','), 'Each person needs a name without commas.', 'people');
      check(
        !index.has(n.toLowerCase()),
        `“${n}” is listed twice. Give each person a distinct name.`,
        'people',
      );
      index.set(n.toLowerCase(), i);
    });
    const find = (n: string, row: number) => {
      const i = index.get(n.trim().toLowerCase());
      check(i !== undefined, `Row ${row}: “${n.trim()}” is not in the list of people.`, 'expenses');
      return i;
    };
    const paid = names.map(() => 0);
    const share = names.map(() => 0);
    expenses.forEach((e, r) => {
      const cents = Math.round(e.amount * 100);
      paid[find(e.payer, r + 1)] += cents;
      const listed = e.sharedBy.split(',').filter((s) => s.trim());
      const group = listed.length
        ? [...new Set(listed.map((s) => find(s, r + 1)))]
        : names.map((_, i) => i);
      const each = Math.floor(cents / group.length);
      let left = cents - each * group.length;
      // Rotate who absorbs leftover cents from one expense to the next.
      for (let k = 0; k < group.length; k++) {
        const i = group[(k + r) % group.length];
        share[i] += each + (left > 0 ? 1 : 0);
        left--;
      }
    });
    const net = names.map((_, i) => paid[i] - share[i]);
    const open = net.slice();
    const payments: { from: string; to: string; amount: number }[] = [];
    for (;;) {
      let hi = 0;
      let lo = 0;
      open.forEach((v, i) => {
        if (v > open[hi]) hi = i;
        if (v < open[lo]) lo = i;
      });
      const move = Math.min(open[hi], -open[lo]);
      if (move <= 0) break;
      payments.push({ from: names[lo], to: names[hi], amount: move / 100 });
      open[hi] -= move;
      open[lo] += move;
    }
    return {
      total: sum(paid) / 100,
      summary: payments.length
        ? payments.map((p) => `${p.from} pays ${p.to} $${p.amount.toFixed(2)}`).join('\n')
        : 'Everyone is already even.',
      payments,
      balances: names.map((name, i) => ({
        name,
        paid: paid[i] / 100,
        share: share[i] / 100,
        balance: net[i] / 100,
      })),
    };
  },
  examples: [
    {
      title: 'Weekend trip for three',
      inputs: {
        people: ['Ana', 'Ben', 'Chloe'],
        expenses: [
          { what: 'Cabin', payer: 'Ana', amount: 450, sharedBy: '' },
          { what: 'Groceries', payer: 'Ben', amount: 120, sharedBy: '' },
          { what: 'Fuel', payer: 'Ana', amount: 60, sharedBy: '' },
        ],
      },
      outputs: {
        total: 630,
        payments: [
          { from: 'Chloe', to: 'Ana', amount: 210 },
          { from: 'Ben', to: 'Ana', amount: 90 },
        ],
      },
    },
    {
      title: 'An expense for only two',
      inputs: {
        people: ['Sam', 'Lee', 'Kim'],
        expenses: [
          { what: 'Dinner', payer: 'Sam', amount: 90, sharedBy: '' },
          { what: 'Tickets', payer: 'Lee', amount: 50, sharedBy: 'Lee, Kim' },
        ],
      },
      outputs: {
        payments: [
          { from: 'Kim', to: 'Sam', amount: 55 },
          { from: 'Lee', to: 'Sam', amount: 5 },
        ],
      },
    },
    {
      title: 'Already even',
      inputs: {
        people: ['A', 'B'],
        expenses: [
          { what: 'x', payer: 'A', amount: 10, sharedBy: '' },
          { what: 'y', payer: 'B', amount: 10, sharedBy: '' },
        ],
      },
      outputs: { payments: [], summary: 'Everyone is already even.' },
    },
  ],
  refusals: [
    {
      inputs: {
        people: ['A', 'B'],
        expenses: [{ what: 'x', payer: 'C', amount: 5, sharedBy: '' }],
      },
      message: 'not in the list',
    },
  ],
});

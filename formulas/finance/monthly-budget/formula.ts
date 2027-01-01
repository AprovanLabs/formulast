import { check, defineFormula, f, parseDate, round, sum } from 'formulast';
import { currencyInput, moneyText } from 'formulast/lib/money';
import { amount, cents, inRange, money, names } from '../_shared/w2-money-fields';

const EVERY = {
  weekly: 'Weekly',
  biweekly: 'Every 2 weeks',
  semimonthly: 'Twice a month',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  halfYearly: 'Every 6 months',
  yearly: 'Yearly',
};
type Every = keyof typeof EVERY;
const PER_YEAR: Record<Every, number> = {
  weekly: 52,
  biweekly: 26,
  semimonthly: 24,
  monthly: 12,
  quarterly: 4,
  halfYearly: 2,
  yearly: 1,
};

const GROUPS = {
  housing: 'Housing',
  food: 'Food',
  transport: 'Transport',
  utilities: 'Utilities',
  health: 'Health',
  insurance: 'Insurance',
  debt: 'Debt',
  family: 'Family',
  personal: 'Personal',
  giving: 'Giving',
  savings: 'Savings',
  other: 'Other',
};
type Group = keyof typeof GROUPS;

const often = () => f.choice({ label: 'How often', options: EVERY, default: 'monthly' });
const monthIndex = (d: string) => {
  const { year, month } = parseDate(d);
  return year * 12 + month;
};

const ex = (item: string, group: Group, amt: number, every: Every = 'monthly') => ({
  item,
  group,
  amount: amt,
  every,
});

export default defineFormula({
  title: 'Monthly budget',
  summary:
    'Turns itemized income, expenses, and savings goals into one monthly plan and shows what is left to assign.',
  about:
    'A zero-based budget gives every unit of income a job, so the aim is to bring the unassigned amount to zero. Each line is converted to an average month: weekly amounts count 52 times a year, every two weeks 26, twice a month 24. Lines are rounded to the cent, or to the whole yen, so they add up. A sinking fund spreads what is still missing evenly over the months from the budget month through the target month, both included, rounded up to the same unit. Funds earn no interest, and their yearly figure counts at most the next 12 months. To budget on the cautious side, count only two paychecks a month from pay every two weeks, or four from weekly pay, and treat the extra ones as windfalls.',
  tags: [
    'zero based budget',
    'budget',
    'sinking fund',
    'budget planner',
    'household expenses',
    'where does my money go',
    'how much is left each month',
    'give every dollar a job',
    'spending plan',
  ],
  equation:
    'per month = amount × times per year ÷ 12\nfund per month = (target − saved) ÷ months left, rounded up\nunassigned = income − expenses − sinking funds',
  inputs: {
    income: f.table({
      label: 'Take-home income',
      min: 1,
      max: 10,
      columns: {
        source: f.text({ label: 'Source', maxLength: 40 }),
        amount: amount('Amount'),
        every: often(),
      },
    }),
    expenses: f.table({
      label: 'Expenses',
      max: 60,
      default: [],
      columns: {
        item: f.text({ label: 'Item', maxLength: 40 }),
        group: f.choice({ label: 'Category', options: GROUPS, default: 'other' }),
        amount: amount('Amount'),
        every: often(),
      },
    }),
    month: f.optional(
      f.date({
        label: 'Budget month',
        help: 'Any day in the month you are budgeting. Needed for sinking funds.',
      }),
    ),
    funds: f.table({
      label: 'Sinking funds',
      help: 'Goals to save toward by a date, such as a holiday or car repairs.',
      max: 20,
      default: [],
      columns: {
        goal: f.text({ label: 'Goal', maxLength: 40 }),
        target: amount('Target'),
        saved: amount('Saved', { default: 0 }),
        by: f.date({ label: 'Needed by' }),
      },
    }),
    payBasis: f.choice({
      label: 'Weekly and two-weekly pay',
      options: { average: 'Average over the year', lean: 'Only 4 or 2 paychecks a month' },
      default: 'average',
      advanced: true,
    }),
    currency: currencyInput(),
  },
  outputs: {
    unassigned: money('Left to assign'),
    status: f.text({ label: 'Status' }),
    monthlyIncome: money('Income per month'),
    monthlyExpenses: money('Expenses per month'),
    monthlyFunds: money('Sinking funds per month'),
    assignedShare: f.optional(f.percent({ label: 'Share of income assigned', decimals: 1 })),
    groups: f.table({
      label: 'By category',
      columns: {
        group: f.text({ label: 'Category' }),
        monthly: money('Per month'),
        share: f.optional(f.percent({ label: 'Of income', decimals: 1 })),
      },
    }),
    fundPlan: f.table({
      label: 'Sinking fund plan',
      columns: {
        goal: f.text({ label: 'Goal' }),
        remaining: money('Still needed'),
        months: f.integer({ label: 'Months' }),
        monthly: money('Per month'),
      },
    }),
    lines: f.table({
      label: 'All lines',
      columns: {
        line: f.text({ label: 'Line' }),
        group: f.text({ label: 'Category' }),
        monthly: money('Per month'),
        yearly: money('Per year'),
      },
    }),
  },
  compute: ({ income, expenses, funds, month, payBasis, currency }) => {
    const inNames = names(
      income.map((r) => r.source),
      'income',
      'income source',
    );
    const exNames = names(
      expenses.map((r) => r.item),
      'expenses',
      'expense',
    );
    const fundNames = names(
      funds.map((r) => r.goal),
      'funds',
      'fund',
    );
    if (month) inRange(month, 'month');
    check(!funds.length || month, 'Pick the budget month to plan sinking funds.', 'month');

    // Work in the smallest unit of the currency: cents, or whole yen.
    const unit = currency === 'JPY' ? 1 : 100;
    const minor = (v: number) => (unit === 1 ? round(v) : cents(v));
    const perMonth = (v: number, n: number) => Math.round((minor(v) * n) / 12);

    const lines: { line: string; group: string; monthly: number; yearly: number }[] = [];
    let inc = 0;
    income.forEach((r, i) => {
      const n =
        payBasis === 'lean' && r.every === 'weekly'
          ? 48
          : payBasis === 'lean' && r.every === 'biweekly'
            ? 24
            : PER_YEAR[r.every];
      const m = perMonth(r.amount, n);
      inc += m;
      lines.push({
        line: inNames[i],
        group: 'Income',
        monthly: m / unit,
        yearly: (minor(r.amount) * n) / unit,
      });
    });
    const totals = new Map<string, number>();
    let exp = 0;
    expenses.forEach((r, i) => {
      const n = PER_YEAR[r.every];
      const m = perMonth(r.amount, n);
      const g = GROUPS[r.group];
      exp += m;
      totals.set(g, (totals.get(g) ?? 0) + m);
      lines.push({
        line: exNames[i],
        group: g,
        monthly: m / unit,
        yearly: (minor(r.amount) * n) / unit,
      });
    });
    let saved = 0;
    const fundPlan = funds.map((r, i) => {
      inRange(r.by, 'funds');
      const months = monthIndex(r.by) - monthIndex(month!) + 1;
      check(
        months >= 1,
        `"${fundNames[i]}" is due before the budget month. Move its date or remove it.`,
        'funds',
      );
      const need = Math.max(0, minor(r.target) - minor(r.saved));
      const m = Math.ceil(need / months);
      saved += m;
      lines.push({
        line: fundNames[i],
        group: 'Sinking funds',
        monthly: m / unit,
        yearly: Math.min(need, m * 12) / unit,
      });
      return { goal: fundNames[i], remaining: need / unit, months, monthly: m / unit };
    });
    if (funds.length) totals.set('Sinking funds', saved);

    const left = inc - exp - saved;
    const share = (v: number) => (inc > 0 ? (v / inc) * 100 : null);
    const say = (v: number) => moneyText(v / unit, currency);
    return {
      unassigned: left / unit,
      status:
        left === 0
          ? 'Balanced: all income has a job'
          : left > 0
            ? `Assign ${say(left)} more to reach zero`
            : `Over budget: cut ${say(-left)} or add income`,
      monthlyIncome: inc / unit,
      monthlyExpenses: exp / unit,
      monthlyFunds: saved / unit,
      assignedShare: share(exp + saved),
      groups: [...totals]
        .sort((a, b) => b[1] - a[1])
        .map(([group, v]) => ({ group, monthly: v / unit, share: share(v) })),
      fundPlan,
      lines,
    };
  },
  checks: {
    'Categories add up': (o) =>
      Math.abs(sum(o.groups.map((g) => g.monthly)) - o.monthlyExpenses - o.monthlyFunds) < 0.005,
    'Funds reach their targets': (o) =>
      o.fundPlan.every((x) => x.monthly * x.months >= x.remaining - 0.005),
  },
  examples: [
    {
      title: 'Household with three savings goals',
      inputs: {
        income: [
          { source: 'Salary', amount: 2100, every: 'biweekly' },
          { source: 'Freelance', amount: 400, every: 'monthly' },
        ],
        expenses: [
          ex('Rent', 'housing', 1600),
          ex('Groceries', 'food', 150, 'weekly'),
          ex('Utilities', 'utilities', 180),
          ex('Car insurance', 'insurance', 720, 'halfYearly'),
          ex('Fuel', 'transport', 90),
          ex('Student loan', 'debt', 320),
          ex('Eating out', 'food', 60, 'weekly'),
          ex('Subscriptions', 'personal', 240, 'yearly'),
          ex('Childcare', 'family', 250),
          ex('Retirement', 'savings', 500),
          ex('Health cover', 'health', 300),
        ],
        funds: [
          { goal: 'Summer trip', target: 2400, saved: 600, by: '2027-08-15' },
          { goal: 'Holiday gifts', target: 1200, saved: 300, by: '2027-12-01' },
          { goal: 'Car repairs', target: 900, saved: 0, by: '2027-10-31' },
        ],
        month: '2027-03-01',
      },
      outputs: {
        unassigned: 157.5,
        monthlyIncome: 4950,
        monthlyExpenses: 4290,
        monthlyFunds: 502.5,
        fundPlan: [
          { months: 6, monthly: 300 },
          { months: 10, monthly: 90 },
          { months: 8, monthly: 112.5 },
        ],
      },
    },
    {
      title: 'Rounding to the cent',
      inputs: {
        income: [{ source: 'Pay', amount: 3000 }],
        expenses: [
          ex('Rent', 'housing', 1500),
          ex('Food', 'food', 200, 'weekly'),
          ex('Water', 'utilities', 600, 'quarterly'),
        ],
        funds: [{ goal: 'Laptop', target: 1000, by: '2027-07-10' }],
        month: '2027-05-01',
        currency: 'EUR',
      },
      outputs: { unassigned: 99.99, monthlyExpenses: 2566.67, monthlyFunds: 333.34 },
    },
    {
      title: 'Two paychecks a month',
      inputs: {
        income: [{ source: 'Pay', amount: 1500, every: 'biweekly' }],
        expenses: [ex('Rent', 'housing', 1000), ex('Insurance', 'insurance', 1200, 'yearly')],
        payBasis: 'lean',
      },
      outputs: { monthlyIncome: 3000, unassigned: 1900 },
    },
    {
      title: 'Fully assigned',
      inputs: {
        income: [{ source: 'Pay', amount: 2500, every: 'semimonthly' }],
        expenses: [ex('Everything', 'other', 5000)],
      },
      outputs: { unassigned: 0, status: 'Balanced: all income has a job', assignedShare: 100 },
    },
  ],
  refusals: [
    {
      inputs: {
        income: [{ source: 'Pay', amount: 100 }],
        funds: [{ goal: 'Trip', target: 500, by: '2027-06-01' }],
      },
      message: 'budget month',
    },
  ],
});

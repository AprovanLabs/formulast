import { addMonths, check, defineFormula, f, MONTHS, parseDate, plural, sum } from 'formulast';
import { calendarSpan } from 'formulast/lib/clock';
import { currencyInput, sinking } from 'formulast/lib/money';
import { amount, money, rate, say } from '../_shared/w3-money-fields';
import { byDeadline, depositFor, type Goal, gapOf, leastDeposit, simulate } from './plan';

const MOST = 360;
const GRACE = 120;
const MOST_MONTHLY = 1e8;
const whole = (label: string, help?: string) => money(label, { decimals: 0, help });

const monthName = (d: string) => {
  const { year, month } = parseDate(d);
  return `${MONTHS[month - 1].slice(0, 3)} ${year}`;
};

export default defineFormula({
  title: 'Savings plan',
  summary:
    'Splits one monthly deposit across several dated savings goals and shows which will be funded on time.',
  about:
    'List what you are saving for and when you need it. Deposits arrive monthly on the same day as the start date, beginning one month in, and a deposit on the due date counts. Interest compounds monthly at a twelfth of the annual rate. Money already saved stays with its goal, and each goal’s money is paid out once it is due and funded. The amount needed is the least level deposit that meets every deadline, which funding the earliest deadline first achieves. The shared split gives each goal its own level share, scaled down when money is short, after catching up overdue goals; any surplus goes to the earliest deadline. Ties go to the goal listed first. Late goals are followed for ten more years.',
  tags: [
    'savings goals',
    'sinking funds',
    'multiple savings goals',
    'savings',
    'budget',
    'how much should i save a month',
    'can i afford all my goals',
    'goal tracker',
  ],
  equation:
    'gapⱼ = targetⱼ − savedⱼ × (1 + r)^nⱼ\nneeded = max over deadlines k of Σⱼ≤k gapⱼ ÷ (1 + r)^nⱼ ÷ [(1 − (1 + r)^−nₖ) ÷ r]\nr = annual rate ÷ 12, n = deposits before the due date',
  sources: [
    {
      title:
        'Jackson, “Scheduling a Production Line to Minimize Maximum Tardiness,” UCLA, 1955 (earliest due date rule)',
    },
  ],
  caution: 'An estimate for planning with a steady interest rate, not financial advice.',
  inputs: {
    goals: f.table({
      label: 'Goals',
      min: 1,
      max: 8,
      columns: {
        name: f.text({ label: 'Goal', maxLength: 40 }),
        target: amount('Target', { min: 1 }),
        due: f.date({ label: 'Needed by' }),
        saved: amount('Saved so far', { default: 0 }),
      },
    }),
    monthly: amount('Saved each month', { max: MOST_MONTHLY, help: 'For all goals together.' }),
    start: f.date({ label: 'Plan starts' }),
    order: f.choice({
      label: 'How to split it',
      options: {
        deadline: 'Earliest deadline first',
        even: 'A share for each goal',
        listed: 'In the order listed',
      },
      default: 'deadline',
    }),
    rate: rate('Annual interest rate', { max: 20, default: 0 }),
    late: f.choice({
      label: 'If a goal is short on its date',
      options: { keep: 'Keep saving until funded', stop: 'Take what is there' },
      default: 'keep',
    }),
    currency: currencyInput(),
  },
  outputs: {
    needed: f.optional(
      money('Monthly saving needed for every goal', {
        help: 'The least that meets all deadlines, funding the earliest first.',
      }),
    ),
    status: f.text({ label: 'Where you stand' }),
    neededHere: f.optional(
      money('Monthly saving needed with this split', {
        help: 'Shown when the split you chose needs more than funding the earliest deadline first.',
      }),
    ),
    onTime: f.integer({ label: 'Goals funded on time' }),
    shortfall: money('Short on the due dates'),
    binding: f.optional(f.text({ label: 'Goal that sets the pace' })),
    finished: f.optional(
      f.date({ label: 'All goals ready by', help: 'When no goal needs another deposit.' }),
    ),
    deposited: money('Total deposited'),
    interest: money('Interest earned'),
    spare: money('Unassigned before the last due date', { help: 'Deposits no goal needed.' }),
    results: f.table({
      label: 'Goal by goal',
      columns: {
        goal: f.text({ label: 'Goal' }),
        outcome: f.text({ label: 'Outcome' }),
        due: f.date({ label: 'Due' }),
        first: money('First deposit'),
        alone: f.optional(
          money('Monthly alone', { help: 'Level deposit that funds this goal by itself.' }),
        ),
        atDue: money('Saved by due date'),
        funded: f.optional(f.date({ label: 'Ready' })),
      },
    }),
    balances: f.grid({
      label: 'Balances by month',
      of: whole('Balance'),
      labels: true,
      max: 500,
      maxColumns: 8,
    }),
    spans: f.hidden(
      f.table({
        label: 'Timeline',
        columns: {
          goal: f.text({ label: 'Goal' }),
          phase: f.text({ label: 'Phase' }),
          from: f.date({ label: 'From' }),
          to: f.date({ label: 'To' }),
        },
      }),
    ),
  },
  chart: [
    {
      type: 'area',
      table: 'balances',
      title: 'Balance of each goal',
      stacked: true,
      curve: 'step',
    },
    {
      type: 'timeline',
      table: 'spans',
      title: 'When each goal is ready',
      label: 'phase',
      lane: 'goal',
      group: 'phase',
      start: 'from',
      end: 'to',
    },
  ],
  compute: (i) => {
    check(
      i.start >= '1900-01-01' && i.start <= '2199-12-31',
      'Start between 1900 and 2199.',
      'start',
    );
    const seen = new Set<string>();
    const goals: Goal[] = i.goals.map((g, j) => {
      const name = g.name.trim();
      check(name, `Give goal ${j + 1} a name.`, 'goals');
      check(
        !seen.has(name.toLowerCase()),
        `"${name}" is listed twice. Give each goal its own name.`,
        'goals',
      );
      seen.add(name.toLowerCase());
      check(g.due > i.start, `"${name}" must be due after the plan starts.`, 'goals');
      check(g.due <= addMonths(i.start, MOST), `"${name}" is more than 30 years away.`, 'goals');
      return {
        name,
        target: g.target,
        saved: g.saved,
        months: calendarSpan(i.start, g.due).months,
      };
    });
    const r = i.rate / 1200;
    const keep = i.late === 'keep';
    const last = Math.max(...goals.map((g) => g.months));
    const { amount: needed, binding } = leastDeposit(goals, r);
    const run = simulate(goals, i.monthly, r, i.order, keep, keep ? last + GRACE : last);
    const day = (m: number) => addMonths(i.start, m);
    const end = run.history.length - 1;

    let onTime = 0;
    let shortfall = 0;
    const spans: { goal: string; phase: string; from: string; to: string }[] = [];
    const results = goals.map((g, j) => {
      const o = run.out[j];
      const due = i.goals[j].due;
      const ok = o.funded !== null && o.funded <= g.months;
      const span = (phase: string, from: string, to: string) =>
        spans.push({ goal: g.name, phase, from, to });
      let outcome: string;
      if (ok) {
        onTime++;
        outcome = 'On time';
        const ready = day(o.funded!);
        if (o.funded! > 0) span('Saving', i.start, ready);
        span('Ready', ready, due);
      } else {
        shortfall += g.target - o.atDue;
        span('Saving', i.start, due);
        if (o.funded !== null) {
          outcome = `${plural(o.funded - g.months, 'month')} late`;
          span('Late', due, day(o.funded));
        } else if (keep) {
          outcome = 'Over 10 years late';
          span('Late', due, day(end));
        } else outcome = `${Math.floor((o.atDue / g.target) * 100)}% funded`;
      }
      const gap = gapOf(g, r);
      return {
        goal: g.name,
        outcome,
        due,
        first: o.first,
        alone: gap === 0 ? 0 : g.months ? gap / sinking(r, g.months) : null,
        atDue: o.atDue,
        funded: o.funded === null ? null : day(o.funded),
      };
    });

    // Thin long plans to an even step, keeping each goal's peak in its interval.
    const every = [1, 2, 3, 6, 12].find((k) => end / k <= 60) ?? 12;
    const order = byDeadline(goals);
    const labels: string[] = [];
    const rows: number[][] = [];
    for (let m = 0; m <= end + (end % every ? every - (end % every) : 0); m += every) {
      labels.push(monthName(day(m)));
      rows.push(
        order.map((j) => {
          let v = run.history[m]?.[j] ?? 0;
          for (let k = Math.max(1, m - every + 1); k < m; k++)
            if (run.out[j].closed === k) v = Math.max(v, run.history[k][j]);
          return v;
        }),
      );
    }

    const n = goals.length;
    const text = (v: number) => say(v, i.currency);
    const here = needed === null ? null : Math.max(needed, depositFor(goals, r, i.order)!);
    const costlier = here !== null && here > needed! * (1 + 1e-9) + 1e-9;
    // Whole amounts rounded up, so following the advice is always enough.
    const more = (v: number) => Math.max(1, Math.ceil(v - i.monthly - 1e-9 * Math.max(1, v)));
    const reachable = (v: number) => i.monthly + more(v) <= MOST_MONTHLY;
    let status: string;
    if (onTime === n) {
      const extra = here === null ? 0 : Math.floor(i.monthly - here + 1e-9 * Math.max(1, here));
      status =
        extra >= 1
          ? `Every goal is on time, with ${text(extra)} a month to spare.`
          : n === 1
            ? 'Your goal is on time.'
            : 'Every goal is on time.';
    } else {
      status = `${onTime} of ${plural(n, 'goal')} on time.`;
      if (needed === null || here === null)
        status += ` "${goals[binding].name}" is due before the first deposit.`;
      else if (costlier && needed <= i.monthly)
        status += ` Funding the earliest deadline first would meet them all${reachable(here) ? `, or add ${text(more(here))} a month` : ''}.`;
      else if (costlier && reachable(needed) && !reachable(here))
        status += ` Add ${text(more(needed))} a month and fund the earliest deadline first.`;
      else if (costlier && reachable(here) && more(needed) < more(here))
        status += ` Add ${text(more(here))} a month, or add ${text(more(needed))} and fund the earliest deadline first.`;
      else if (reachable(here)) status += ` Add ${text(more(here))} a month.`;
      else status += ' Lower a target or move a date later.';
    }

    const done = run.out.every((o) => o.funded !== null);
    return {
      needed,
      status,
      neededHere: costlier ? here : null,
      onTime,
      shortfall,
      binding: binding < 0 ? null : goals[binding].name,
      finished: done ? day(Math.max(...run.out.map((o) => o.funded!))) : null,
      deposited: sum(run.out.map((o) => o.deposited)),
      interest: sum(run.out.map((o) => o.interest)),
      spare: run.spare,
      results,
      balances: { columns: order.map((j) => goals[j].name), labels, rows },
      spans,
    };
  },
  checks: {
    'Deposits stay within the monthly amount': (o, i) =>
      sum(o.results.map((g) => g.first)) <= i.monthly * (1 + 1e-9) + 1e-6,
    'The needed amount is enough in deadline order': (o, i) =>
      i.order !== 'deadline' ||
      o.needed === null ||
      i.monthly >= o.needed === (o.onTime === i.goals.length) ||
      Math.abs(i.monthly - o.needed) <= 1e-6 * Math.max(1, o.needed),
    'The amount for the chosen split is enough': (o, i) =>
      o.neededHere === null ||
      i.monthly >= o.neededHere === (o.onTime === i.goals.length) ||
      Math.abs(i.monthly - o.neededHere) <= 1e-6 * Math.max(1, o.neededHere),
    'No other split beats deadline order on feasibility': (o, i) =>
      o.onTime < i.goals.length || (o.needed !== null && i.monthly >= o.needed * (1 - 1e-6) - 1e-6),
  },
  probes: [
    {
      start: '2027-01-01',
      monthly: 500,
      rate: 20,
      order: 'even',
      goals: Array.from({ length: 8 }, (_, j) => ({
        name: `Goal ${j + 1}`,
        target: 1e9,
        due: `${2050 + (j % 7)}-01-01`,
      })),
    },
  ],
  examples: [
    {
      title: 'Four goals on 1,500 a month',
      inputs: {
        start: '2027-01-01',
        monthly: 1500,
        goals: [
          { name: 'Summer trip', target: 4000, due: '2027-07-01', saved: 1000 },
          { name: 'Emergency fund', target: 12000, due: '2027-12-01', saved: 5000 },
          { name: 'New car', target: 15000, due: '2028-09-01', saved: 2000 },
          { name: 'Home deposit', target: 30000, due: '2030-01-01', saved: 6000 },
        ],
        rate: 4,
      },
      outputs: {
        needed: 1244.0428,
        onTime: 4,
        shortfall: 0,
        finished: '2029-07-01',
        deposited: 44316.2776,
        interest: 2683.7224,
        spare: 9683.7224,
      },
      tolerance: 0.01,
    },
    {
      title: 'Two goals, no interest',
      inputs: {
        start: '2027-01-01',
        monthly: 500,
        goals: [
          { name: 'Laptop', target: 1200, due: '2027-05-01', saved: 0 },
          { name: 'Move', target: 3000, due: '2027-11-01', saved: 0 },
        ],
      },
      outputs: {
        needed: 420,
        onTime: 2,
        shortfall: 0,
        finished: '2027-10-01',
        deposited: 4200,
        interest: 0,
        spare: 800,
      },
      tolerance: 0.01,
    },
    {
      title: 'Splitting a tight budget evenly',
      inputs: {
        start: '2027-01-01',
        monthly: 800,
        goals: [
          { name: 'Wedding', target: 9000, due: '2028-07-01', saved: 3000 },
          { name: 'Move', target: 6000, due: '2027-07-01', saved: 0 },
          { name: 'Car repair', target: 6000, due: '2028-01-01', saved: 0 },
        ],
        rate: 5,
        order: 'even',
      },
      outputs: {
        needed: 989.6339,
        onTime: 0,
        shortfall: 9315.0272,
        finished: '2028-11-01',
        deposited: 17355.4276,
        interest: 646.1405,
        spare: 0,
      },
      tolerance: 0.01,
    },
    {
      title: 'Funding in listed order',
      inputs: {
        start: '2027-01-01',
        monthly: 1000,
        goals: [
          { name: 'Wedding', target: 9000, due: '2028-07-01', saved: 3000 },
          { name: 'Move', target: 6000, due: '2027-07-01', saved: 0 },
          { name: 'Car repair', target: 6000, due: '2028-01-01', saved: 0 },
        ],
        rate: 5,
        order: 'listed',
        currency: 'EUR',
      },
      outputs: {
        needed: 989.6339,
        onTime: 1,
        shortfall: 10769.2242,
        finished: '2028-07-01',
        deposited: 17266.5319,
        interest: 733.4681,
        spare: 733.4681,
      },
      tolerance: 0.01,
    },
    {
      title: 'Taking what is there on each date',
      inputs: {
        start: '2027-01-01',
        monthly: 700,
        goals: [
          { name: 'Wedding', target: 9000, due: '2028-07-01', saved: 3000 },
          { name: 'Move', target: 6000, due: '2027-07-01', saved: 0 },
          { name: 'Car repair', target: 6000, due: '2028-01-01', saved: 0 },
        ],
        order: 'even',
        late: 'stop',
      },
      outputs: {
        needed: 1000,
        onTime: 1,
        shortfall: 5438.2905,
        finished: null,
        deposited: 12561.7095,
        interest: 0,
        spare: 38.2905,
      },
      tolerance: 0.01,
    },
    {
      title: 'One long-term goal',
      inputs: {
        start: '2027-01-01',
        monthly: 130,
        goals: [{ name: 'College fund', target: 50000, due: '2045-01-01', saved: 0 }],
        rate: 6,
      },
      outputs: {
        needed: 129.0812,
        onTime: 1,
        shortfall: 0,
        finished: '2044-11-01',
        deposited: 27725.6803,
        interest: 22274.3197,
        spare: 354.3197,
      },
      tolerance: 0.01,
    },
  ],
  refusals: [
    {
      inputs: {
        start: '2027-01-01',
        monthly: 100,
        goals: [
          { name: 'Trip', target: 500, due: '2027-06-01' },
          { name: 'trip', target: 900, due: '2027-08-01' },
        ],
      },
      message: 'listed twice',
    },
    {
      inputs: {
        start: '2027-03-01',
        monthly: 100,
        goals: [{ name: 'Trip', target: 500, due: '2027-02-01' }],
      },
      message: 'after the plan starts',
    },
  ],
});

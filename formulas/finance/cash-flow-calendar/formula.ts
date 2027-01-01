import { check, dayNumber, defineFormula, f, fromDayNumber, plural, sum } from 'formulast';
import { currencyInput } from 'formulast/lib/money';
import { amount, cents, inRange, money, names } from '../_shared/w2-money-fields';
import { landing, occurrences, REPEATS, type Repeat } from './schedule';

const ROWS = 30;
const DAYS = 366;

const flows = (label: string, help: string, min?: number) =>
  f.table({
    label,
    help,
    min,
    max: ROWS,
    default: min ? undefined : [],
    columns: {
      name: f.text({ label: 'Name', maxLength: 40 }),
      amount: amount('Amount'),
      repeats: f.choice({ label: 'Repeats', options: REPEATS, default: 'monthly' }),
      date: f.date({ label: 'First date' }),
    },
  });

const row = (name: string, amt: number, repeats: Repeat, date: string) => ({
  name,
  amount: amt,
  repeats,
  date,
});

export default defineFormula({
  title: 'Cash flow calendar',
  summary:
    'Projects your bank balance day by day from paydays and bills and finds the lowest point.',
  about:
    'Enter the balance at the start of the first day, then each payday and bill with the first date it happens. Earlier dates are fine for anything already running; nothing happens before its first date. Each balance is at the end of the day, after that day’s money in and out. Twice a month falls on the given day and 15 days apart, such as the 1st and 16th, or pairs it with the last day of the month. A date past the end of a short month moves to its last day. Weekend moves skip Saturday and Sunday but not holidays. A first payment never moves earlier than its date, so it goes to Monday. A later payment moved outside the range is left out and noted; one moved before the start is taken as already in the starting balance. Add everyday spending as a weekly bill so the projection stays realistic.',
  tags: [
    'cash flow',
    'bill calendar',
    'paycheck',
    'bank balance',
    'overdraft',
    'budget',
    'will i run out before payday',
    'when is my balance lowest',
    'checking account forecast',
  ],
  equation:
    'balance at end of day = previous balance + money in − money out\nneeded to stay above buffer = max(0, buffer − lowest balance)',
  inputs: {
    balance: amount('Starting balance', { min: -1e9 }),
    start: f.date({ label: 'Start date' }),
    days: f.integer({ label: 'Days ahead', unit: 'days', min: 7, max: DAYS, default: 90 }),
    buffer: amount('Buffer to keep', {
      default: 0,
      help: 'Days ending below this amount are flagged.',
    }),
    income: flows('Paydays and other income', 'The first date can be any past or future payday.'),
    bills: flows('Bills and spending', 'Use the 31st for the last day of every month.', 1),
    pairing: f.choice({
      label: 'Twice-a-month dates',
      options: { apart: '15 days apart', monthEnd: 'Given day and last day' },
      default: 'apart',
      advanced: true,
      help: 'With the last day, a first date that is itself a month end pairs with the 15th.',
    }),
    weekends: f.choice({
      label: 'Dates on a weekend',
      options: {
        keep: 'Keep the date',
        bank: 'Pay on Friday, bills on Monday',
        before: 'Move to Friday',
        after: 'Move to Monday',
      },
      default: 'keep',
      advanced: true,
      help: 'A first payment that would move before its own date goes to Monday instead.',
    }),
    currency: currencyInput(),
  },
  outputs: {
    lowest: money('Lowest balance'),
    lowestOn: f.date({ label: 'Lowest on' }),
    daysBelow: f.integer({ label: 'Days below buffer' }),
    firstBelow: f.optional(f.date({ label: 'First day below buffer' })),
    topUp: money('Extra needed to stay above buffer'),
    daysOverdrawn: f.integer({ label: 'Days overdrawn' }),
    closing: money('Closing balance'),
    totalIn: money('Total in'),
    totalOut: money('Total out'),
    movedOut: f.optional(f.text({ label: 'Moved outside this range' })),
    daily: f.table({
      label: 'Daily balances',
      max: DAYS,
      columns: {
        day: f.date({ label: 'Date' }),
        moneyIn: money('In'),
        moneyOut: money('Out'),
        end: money('Balance'),
        below: f.boolean({ label: 'Below buffer' }),
      },
    }),
    events: f.table({
      label: 'Scheduled payments',
      max: 1000,
      columns: {
        day: f.date({ label: 'Date' }),
        name: f.text({ label: 'Name' }),
        change: money('Amount'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'daily',
    x: 'day',
    y: ['end'],
    title: 'Balance by day',
    lines: [
      { y: 'buffer', label: 'Buffer' },
      { x: 'lowestOn', label: 'Lowest' },
    ],
  },
  compute: ({ balance, start, days, buffer, income, bills, pairing, weekends }) => {
    inRange(start, 'start');
    const s = dayNumber(start);
    const e = s + days - 1;
    const window: [string, string] = [start, fromDayNumber(e)];
    const byDay: { name: string; c: number }[][] = Array.from({ length: days }, () => []);
    let count = 0;
    const early: string[] = [];
    const late: string[] = [];
    const add = (rows: typeof income, field: string, what: string, sign: number) => {
      const label = names(
        rows.map((r) => r.name),
        field,
        what,
      );
      const move = weekends === 'bank' ? (sign > 0 ? 'before' : 'after') : weekends;
      rows.forEach((r, i) => {
        inRange(r.date, field);
        const c = sign * cents(r.amount);
        const anchor = dayNumber(r.date);
        for (const d0 of occurrences(
          r.date,
          r.repeats,
          s - 2,
          e + 2,
          window,
          pairing === 'monthEnd',
        )) {
          const d = landing(d0, anchor, move);
          if (d < s || d > e) {
            if (d0 >= s && d0 <= e && c !== 0)
              (d < s ? early : late).push(`${label[i]} (${fromDayNumber(d0)})`);
            continue;
          }
          check(
            ++count <= 1000,
            'That is over 1,000 payments. Shorten the range or combine rows.',
            'days',
          );
          byDay[d - s].push({ name: label[i], c });
        }
      });
    };
    add(income, 'income', 'income', 1);
    add(bills, 'bills', 'bill', -1);

    const floor = cents(buffer);
    let bal = cents(balance);
    let low = Infinity;
    let lowAt = 0;
    let below = 0;
    let first = -1;
    let over = 0;
    let tin = 0;
    let tout = 0;
    const events: { day: string; name: string; change: number }[] = [];
    const daily = byDay.map((list, i) => {
      const day = fromDayNumber(s + i);
      let a = 0;
      let b = 0;
      for (const x of list) {
        if (x.c > 0) a += x.c;
        else b -= x.c;
        events.push({ day, name: x.name, change: x.c / 100 });
      }
      bal += a - b;
      tin += a;
      tout += b;
      if (bal < low) [low, lowAt] = [bal, i];
      if (bal < floor) {
        below++;
        if (first < 0) first = i;
      }
      if (bal < 0) over++;
      return { day, moneyIn: a / 100, moneyOut: b / 100, end: bal / 100, below: bal < floor };
    });
    const some = (l: string[]) =>
      l.length > 3 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : l.join(', ');
    const notes: string[] = [];
    if (early.length)
      notes.push(
        `${plural(early.length, 'payment')} moved before the start, taken as already in the starting balance: ${some(early)}.`,
      );
    if (late.length)
      notes.push(`${plural(late.length, 'payment')} moved past the end: ${some(late)}.`);
    return {
      lowest: low / 100,
      lowestOn: daily[lowAt].day,
      daysBelow: below,
      firstBelow: first < 0 ? null : daily[first].day,
      topUp: Math.max(0, floor - low) / 100,
      daysOverdrawn: over,
      closing: bal / 100,
      totalIn: tin / 100,
      totalOut: tout / 100,
      movedOut: notes.length ? notes.join(' ') : null,
      daily,
      events,
    };
  },
  checks: {
    'Flows add up to the closing balance': (o, i) =>
      Math.abs(cents(i.balance) / 100 + o.totalIn - o.totalOut - o.closing) < 0.01 &&
      Math.abs(sum(o.events.map((x) => x.change)) - (o.totalIn - o.totalOut)) < 0.05,
    'Lowest is the minimum': (o) => o.daily.every((d) => d.end >= o.lowest),
  },
  probes: [
    {
      days: DAYS,
      weekends: 'bank',
      income: Array.from({ length: 9 }, (_, i) => row(`Pay ${i}`, 100, 'weekly', '1950-01-01')),
      bills: Array.from({ length: 9 }, (_, i) => row(`Bill ${i}`, 50, 'weekly', '1950-01-02')),
    },
    {
      days: DAYS,
      bills: Array.from({ length: ROWS }, (_, i) =>
        row(`Bill ${i}`, 50, i % 2 ? 'semimonthly' : 'monthly', '1950-01-31'),
      ),
    },
  ],
  examples: [
    {
      title: 'Three months with a big April bill',
      inputs: {
        balance: 2300,
        start: '2027-03-01',
        days: 92,
        buffer: 500,
        income: [
          row('Paycheck', 2150, 'biweekly', '2027-03-05'),
          row('Side work', 450, 'monthly', '2027-03-20'),
        ],
        bills: [
          row('Rent', 1650, 'monthly', '2027-03-01'),
          row('Groceries', 190, 'weekly', '2027-03-06'),
          row('Car loan', 385, 'monthly', '2027-03-12'),
          row('Utilities', 140, 'monthly', '2027-03-18'),
          row('Credit card', 1150, 'monthly', '2027-03-16'),
          row('Car insurance', 1750, 'yearly', '2026-04-14'),
          row('Dentist', 650, 'once', '2027-04-13'),
        ],
      },
      outputs: {
        lowest: 300,
        lowestOn: '2027-04-14',
        daysBelow: 2,
        firstBelow: '2027-04-14',
        topUp: 200,
        closing: 3855,
        totalIn: 16400,
        totalOut: 14845,
      },
    },
    {
      title: 'Paid on the 15th and last day',
      inputs: {
        balance: 900,
        start: '2027-01-01',
        buffer: 300,
        pairing: 'monthEnd',
        income: [row('Salary', 1400, 'semimonthly', '2027-01-15')],
        bills: [
          row('Rent', 1500, 'monthly', '2027-01-31'),
          row('Phone', 65, 'monthly', '2027-01-10'),
        ],
      },
      outputs: {
        lowest: 835,
        lowestOn: '2027-01-10',
        daysBelow: 0,
        firstBelow: null,
        closing: 4605,
        totalIn: 8400,
      },
    },
    {
      title: 'Overdrawn, with weekend moves',
      inputs: {
        balance: 400,
        start: '2027-05-01',
        days: 60,
        weekends: 'bank',
        currency: 'EUR',
        income: [row('Wages', 1100, 'semimonthly', '2027-05-01')],
        bills: [
          row('Rent', 1300, 'monthly', '2027-05-01'),
          row('Food', 200, 'weekly', '2027-05-02'),
        ],
      },
      outputs: {
        lowest: -300,
        lowestOn: '2027-06-14',
        daysBelow: 13,
        firstBelow: '2027-05-10',
        daysOverdrawn: 13,
        closing: 400,
        totalIn: 4400,
      },
    },
    {
      title: 'Leap-day bill',
      inputs: {
        balance: 2500,
        start: '2028-01-31',
        days: 120,
        buffer: 1000,
        income: [row('Pension', 3000, 'monthly', '2028-01-31')],
        bills: [
          row('Membership', 1800, 'yearly', '2024-02-29'),
          row('Loan', 900, 'monthly', '2028-01-31'),
        ],
      },
      outputs: { lowest: 4600, lowestOn: '2028-01-31', closing: 9100, totalOut: 5400 },
    },
  ],
  refusals: [
    {
      inputs: {
        balance: 100,
        start: '2027-01-01',
        bills: [row('Rent', 1, 'once', '2027-01-02'), row('rent', 2, 'once', '2027-01-03')],
      },
      message: 'listed twice',
    },
  ],
});

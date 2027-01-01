import { defineFormula, f, sum } from 'formulast';
import { amount, money, num, up } from '../_shared/common';

export default defineFormula({
  title: 'Headcount plan',
  summary:
    'Plans the hires needed each month to reach a target headcount once expected departures are replaced.',
  about:
    'Each month a twelfth of the annual attrition rate is applied to the opening headcount, and hiring then brings the team back to that month’s goal. The goal climbs in a straight line from today’s headcount to the target, or jumps to the target at once. Monthly figures are expected values and can be fractional; the total is rounded up to whole hires. When the target is below today’s headcount, hiring pauses and attrition does the shrinking. The plan doesn’t include layoffs or the lag between opening a role and filling it.',
  tags: [
    'workforce planning',
    'hiring plan',
    'attrition',
    'backfill',
    'headcount',
    'staffing',
    'hiring',
    'how many people to hire',
  ],
  equation:
    'departures = opening headcount × annual attrition ÷ 12\nhires = max(0, goal − (opening headcount − departures))\nclosing headcount = opening − departures + hires',
  caution:
    'A planning estimate built on a steady attrition rate. Actual departures vary by season, team, and tenure.',
  chart: { type: 'line', table: 'plan', x: 'month', y: ['closing', 'without'], title: 'Headcount' },
  inputs: {
    current: f.integer({ label: 'Current headcount', min: 0, max: 1e7 }),
    target: f.integer({ label: 'Target headcount', min: 0, max: 1e7 }),
    months: f.integer({
      label: 'Months to get there',
      unit: 'months',
      min: 1,
      max: 60,
      default: 12,
    }),
    attrition: f.percent({ label: 'Annual attrition rate', min: 0, max: 300, default: 12 }),
    pace: f.choice({
      label: 'Hiring pace',
      options: { even: 'Evenly over the period', now: 'All in the first month' },
      default: 'even',
    }),
    hireCost: f.optional(amount('Cost per hire', { max: 1e7, advanced: true })),
    salary: f.optional(amount('Average annual cost per employee', { max: 1e8, advanced: true })),
  },
  outputs: {
    hires: f.integer({ label: 'Hires needed' }),
    perMonth: num('Average hires per month', 1),
    departures: num('Expected departures', 1),
    growth: num('Net change in headcount', 1),
    ending: num('Headcount at the end', 1),
    gap: f.optional(num('Above target at the end', 1)),
    recruiting: f.optional(money('Recruiting cost')),
    payroll: f.optional(money('Payroll over the period')),
    plan: f.table({
      label: 'Monthly plan',
      columns: {
        month: f.integer({ label: 'Month' }),
        departures: num('Departures', 1),
        hires: num('Hires', 1),
        closing: num('Headcount', 1),
        without: num('Without hiring', 1),
      },
    }),
  },
  compute: ({ current, target, months, attrition, pace, hireCost, salary }) => {
    const r = attrition / 1200;
    let open = current;
    let without = current;
    let personMonths = 0;
    const plan = [];
    for (let m = 1; m <= months; m++) {
      const goal = pace === 'now' ? target : current + ((target - current) * m) / months;
      const departures = open * r;
      const hires = Math.max(0, goal - (open - departures));
      const closing = open - departures + hires;
      without *= 1 - r;
      personMonths += (open + closing) / 2;
      plan.push({ month: m, departures, hires, closing, without });
      open = closing;
    }
    const total = sum(plan.map((p) => p.hires));
    const hires = Math.max(0, up(total - 1e-9));
    return {
      hires,
      perMonth: total / months,
      departures: sum(plan.map((p) => p.departures)),
      growth: open - current,
      ending: open,
      gap: open - target > 1e-6 ? open - target : null,
      recruiting: hireCost === null ? null : hires * hireCost,
      payroll: salary === null ? null : (personMonths * salary) / 12,
      plan,
    };
  },
  examples: [
    {
      title: 'Growing from 200 to 260 in a year',
      inputs: { current: 200, target: 260, hireCost: 5000, salary: 90000 },
      outputs: {
        hires: 88,
        perMonth: 7.275,
        departures: 27.3,
        growth: 60,
        recruiting: 440000,
        payroll: 20700000,
      },
    },
    {
      title: 'Holding steady',
      inputs: { current: 100, target: 100, months: 6, attrition: 24 },
      outputs: { hires: 12, perMonth: 2, departures: 12 },
    },
    {
      title: 'Hiring everyone up front',
      inputs: { current: 50, target: 80, months: 6, pace: 'now' },
      outputs: { hires: 35, departures: 4.5, perMonth: 5.75 },
    },
    {
      title: 'Shrinking through attrition',
      inputs: { current: 100, target: 90, attrition: 6 },
      outputs: { hires: 0, ending: 94.162281, growth: -5.837719, gap: 4.162281 },
    },
  ],
});

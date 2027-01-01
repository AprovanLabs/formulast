import { check, defineFormula, f, sum } from 'formulast';
import { amount, hours, money, name, named, num, pct } from '../_shared/common';

const TEAM = [
  { person: 'Maya', available: 160, billable: 136, rate: 150, billed: 18360 },
  { person: 'Omar', available: 160, billable: 112, rate: 200, billed: 22400 },
  { person: 'Jess', available: 120, billable: 72, rate: 125, billed: 8100 },
];

export default defineFormula({
  title: 'Billable utilization',
  summary:
    'Measures how much of a services team’s time is billable, how much of that is billed, and the rate actually earned.',
  about:
    'Utilization is billable hours over available hours. Realization is the amount billed over what those hours were worth at standard rates, so discounts and write-offs pull it below 100%. Leaving the billed amount blank assumes full realization. The effective rate spreads billed revenue over billable hours, and the blended rate over all available hours. Team figures are weighted by hours and value. Firms define available hours differently, some removing leave and holidays and some not, so compare like with like.',
  tags: [
    'utilization rate',
    'realization rate',
    'effective hourly rate',
    'billable hours',
    'consulting',
    'agency',
    'professional services',
  ],
  equation:
    'utilization = billable hours ÷ available hours\nstandard value = billable hours × standard rate\nrealization = billed ÷ standard value\neffective rate = billed ÷ billable hours\nrevenue per available hour = billed ÷ available hours',
  inputs: {
    team: f.table({
      label: 'Team',
      min: 1,
      max: 100,
      columns: {
        person: name('Person'),
        available: hours('Available hours', { min: 0.1, max: 10000 }),
        billable: hours('Billable hours', { max: 10000 }),
        rate: amount('Standard rate', { max: 1e6, help: 'Per hour.' }),
        billed: f.optional(amount('Amount billed', { max: 1e10 })),
      },
    }),
    target: f.percent({ label: 'Target utilization', min: 0, max: 150, default: 75 }),
    cost: f.optional(amount('Cost per available hour', { max: 1e6, advanced: true })),
  },
  outputs: {
    utilization: pct('Utilization'),
    realization: f.optional(pct('Realization')),
    effective: f.optional(money('Effective rate per billable hour')),
    blended: money('Revenue per available hour'),
    revenue: money('Billed revenue'),
    leakage: money('Written off or discounted'),
    billableHours: num('Billable hours', 1, 'h'),
    gap: num('Hours short of target', 1, 'h', 'Negative when the team is above target.'),
    gapValue: money('Value of that gap'),
    margin: f.optional(money('Margin over labor cost')),
    marginPct: f.optional(pct('Margin')),
    people: f.table({
      label: 'By person',
      columns: {
        person: f.text({ label: 'Person' }),
        utilization: pct('Utilization'),
        realization: f.optional(pct('Realization')),
        effective: f.optional(money('Effective rate')),
        revenue: money('Billed'),
      },
    }),
  },
  compute: ({ team, target, cost }) => {
    const rows = team.map((t, i) => {
      const person = named(t.person, i, 'Person');
      check(
        t.billable > 0 || !t.billed,
        `${person} has an amount billed but no billable hours.`,
        'team',
      );
      const value = t.billable * t.rate;
      return { ...t, person, value, revenue: t.billed ?? value };
    });
    const available = sum(rows.map((r) => r.available));
    const billable = sum(rows.map((r) => r.billable));
    const value = sum(rows.map((r) => r.value));
    const revenue = sum(rows.map((r) => r.revenue));
    const gap = (available * target) / 100 - billable;
    const gapValue = sum(
      rows.map((r) => {
        const yieldRate = r.value > 0 ? r.revenue / r.value : 1;
        return ((r.available * target) / 100 - r.billable) * r.rate * yieldRate;
      }),
    );
    const margin = cost === null ? null : revenue - cost * available;
    const ratio = (a: number, b: number, k = 1) => (b > 0 ? (a / b) * k : null);
    return {
      utilization: (billable / available) * 100,
      realization: ratio(revenue, value, 100),
      effective: ratio(revenue, billable),
      blended: revenue / available,
      revenue,
      leakage: value - revenue,
      billableHours: billable,
      gap,
      gapValue,
      margin,
      marginPct: margin === null ? null : ratio(margin, revenue, 100),
      people: rows.map((r) => ({
        person: r.person,
        utilization: (r.billable / r.available) * 100,
        realization: ratio(r.revenue, r.value, 100),
        effective: ratio(r.revenue, r.billable),
        revenue: r.revenue,
      })),
    };
  },
  examples: [
    {
      title: 'Three consultants in one month',
      inputs: { team: TEAM },
      // 320/440; value 51800, billed 48860; gap -16*135 + 8*200 + 18*112.5
      outputs: {
        utilization: 72.727273,
        realization: 94.324324,
        effective: 152.6875,
        blended: 111.045455,
        revenue: 48860,
        leakage: 2940,
        gap: 10,
        gapValue: 1465,
      },
    },
    {
      title: 'Freelancer above target, with cost',
      inputs: {
        team: [{ person: 'Me', available: 160, billable: 140, rate: 100 }],
        cost: 50,
      },
      outputs: {
        utilization: 87.5,
        realization: 100,
        gap: -20,
        gapValue: -2000,
        margin: 6000,
        marginPct: 42.857143,
      },
    },
    {
      title: 'Nothing billable yet',
      inputs: { team: [{ person: 'Sam', available: 40, billable: 0, rate: 120 }] },
      outputs: { utilization: 0, realization: null, effective: null, gap: 30, gapValue: 3600 },
    },
  ],
  refusals: [
    {
      inputs: { team: [{ person: 'Sam', available: 40, billable: 0, rate: 120, billed: 500 }] },
      message: 'no billable hours',
    },
  ],
});

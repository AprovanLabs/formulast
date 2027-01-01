import { check, defineFormula, f } from 'formulast';
import { MAX, money, num, owed } from '../_shared/fields';

function payback(cost: number, flows: number[]): number | null {
  let left = cost;
  for (let i = 0; i < flows.length; i++) {
    if (flows[i] >= left && flows[i] > 0) return i + left / flows[i];
    left -= flows[i];
  }
  return null;
}

export default defineFormula({
  title: 'Payback period',
  summary:
    'Finds how long an investment takes to earn back its cost, with and without discounting.',
  about:
    'The payback period is the time until cumulative cash inflows repay the upfront cost. Cash is assumed to arrive evenly within each period, so the result can fall partway through one. The discounted version first reduces later flows to today’s value. If you expect the same flow every period, enter it once and set how many times the list repeats. Payback stops at the first recovery and ignores everything earned or spent afterward, so pair it with net present value. The reading warns when later outflows push the total back below zero.',
  tags: [
    'payback',
    'payback period',
    'discounted payback',
    'capital budgeting',
    'break even',
    'cash flow',
    'roi',
    'how long to earn back cost',
  ],
  equation:
    'payback = full periods before recovery + amount still owed ÷ flow in the next period\ndiscounted flow = flow ÷ (1 + r)^t',
  inputs: {
    cost: owed('Initial investment'),
    flows: f.list({
      label: 'Cash flow per period',
      help: 'In order, such as 4000, 5000, 6000. Negative for later costs.',
      of: f.money({ label: 'Cash flow', min: -MAX, max: MAX }),
      min: 1,
      max: 120,
    }),
    repeat: f.integer({
      label: 'Times the list repeats',
      min: 1,
      max: 120,
      default: 1,
      help: 'For a level flow, enter one amount and repeat it.',
    }),
    rate: f.percent({ label: 'Discount rate per period', min: 0, max: 100, default: 8, step: 0.5 }),
  },
  outputs: {
    period: f.optional(num('Payback period', 2, 'periods')),
    discounted: f.optional(num('Discounted payback period', 2, 'periods')),
    status: f.text({ label: 'Reading' }),
    net: money('Net cash over all periods'),
    npv: money('Net present value'),
    schedule: f.table({
      label: 'Cumulative cash',
      columns: {
        t: f.integer({ label: 'Period' }),
        cumulative: money('Cumulative'),
        present: money('Discounted cumulative'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 't',
    y: ['cumulative', 'present'],
    title: 'Cumulative cash position',
  },
  compute: ({ cost, flows, repeat, rate }) => {
    const all: number[] = [];
    for (let i = 0; i < repeat; i++) all.push(...flows);
    check(all.length <= 199, 'Keep the projection to 199 periods or fewer.', 'repeat');
    const pv = all.map((x, i) => x / (1 + rate / 100) ** (i + 1));
    let c = -cost;
    let d = -cost;
    const schedule = [{ t: 0, cumulative: c, present: d }];
    all.forEach((x, i) => {
      c += x;
      d += pv[i];
      schedule.push({ t: i + 1, cumulative: c, present: d });
    });
    const period = payback(cost, all);
    const discounted = payback(cost, pv);
    // Ignore rounding dust when cumulative cash ends exactly at zero.
    const dust = -1e-9 * (cost + all.reduce((t, x) => t + Math.abs(x), 0));
    return {
      period,
      discounted,
      status:
        period === null
          ? `Not recovered within ${all.length} periods.`
          : c < dust
            ? 'Recovered at first, but later outflows leave cumulative cash negative.'
            : discounted === null
              ? 'Recovered, but not after discounting.'
              : d < dust
                ? 'Recovered at first, but later outflows leave discounted cash negative.'
                : 'Recovered even after discounting.',
      net: c,
      npv: d,
      schedule,
    };
  },
  examples: [
    {
      title: 'Equipment investment',
      inputs: { cost: 100000, flows: [20000, 25000, 30000, 30000, 25000, 20000], rate: 8 },
      outputs: { period: 3.833333333, discounted: 4.833529139, net: 50000, npv: 15435.8243 },
    },
    {
      title: 'Level cash flow',
      inputs: { cost: 50000, flows: [12000], repeat: 6, rate: 10 },
      outputs: { period: 4.166666667, discounted: 5.665894167, net: 22000, npv: 2263.128394 },
    },
    {
      title: 'Never recovered',
      inputs: { cost: 1000, flows: [200, 300] },
      outputs: { period: null, discounted: null, net: -500 },
    },
    {
      title: 'Later costs erase the recovery',
      inputs: { cost: 10000, flows: [6000, 6000, -4000], rate: 8 },
      outputs: {
        period: 1.666666667,
        discounted: 1.864,
        net: -2000,
        npv: -2475.740487,
        status: 'Recovered at first, but later outflows leave cumulative cash negative.',
      },
    },
    {
      title: 'Thin gain after a later cost',
      inputs: { cost: 1000, flows: [1100, -50], rate: 8 },
      outputs: {
        period: 0.909090909,
        discounted: 0.981818182,
        net: 50,
        npv: -24.3484225,
        status: 'Recovered at first, but later outflows leave discounted cash negative.',
      },
    },
  ],
});

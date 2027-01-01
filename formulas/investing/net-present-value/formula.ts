import { defineFormula, f, sum } from 'formulast';
import { ADVICE, MAX, money, num, times } from '../_shared/fields';

export default defineFormula({
  title: 'Net present value',
  summary: 'Values a stream of future cash flows in today’s money at a chosen discount rate.',
  about:
    'Net present value (NPV) discounts each future cash flow back to today and subtracts the upfront cost. A positive result means the project is expected to earn more than the discount rate. Cash flows are assumed to arrive at the end of each period, or at mid-period if you choose that. The answer depends heavily on the discount rate and on forecasts that may be wrong.',
  tags: [
    'npv',
    'present value',
    'discount rate',
    'capital budgeting',
    'cash flow',
    'valuation',
    'profitability index',
    'is this project worth it',
  ],
  equation:
    'NPV = −initial cost + Σ CFₜ ÷ (1 + r)^t\nprofitability index = present value of future flows ÷ initial cost',
  caution: ADVICE,
  inputs: {
    cost: f.money({ label: 'Initial cost today', min: 0, max: MAX }),
    flows: f.list({
      label: 'Cash flows per period',
      help: 'One amount per period in order, without thousands separators: 3000, 4200, 6800.',
      of: f.money({ label: 'Cash flow', min: -MAX, max: MAX }),
      min: 1,
      max: 200,
    }),
    rate: f.percent({ label: 'Discount rate per period', min: -50, max: 100, step: 0.5 }),
    midPeriod: f.boolean({
      label: 'Cash arrives mid-period',
      default: false,
      advanced: true,
      help: 'Discounts each flow half a period less.',
    }),
  },
  outputs: {
    npv: money('Net present value'),
    presentValue: money('Present value of future flows'),
    undiscounted: money('Undiscounted net cash'),
    index: f.optional(times('Profitability index')),
    verdict: f.text({ label: 'Reading' }),
    schedule: f.table({
      label: 'Discounted flows',
      columns: {
        period: f.integer({ label: 'Period' }),
        flow: money('Cash flow'),
        factor: num('Factor', 4),
        present: money('Present value'),
      },
    }),
  },
  chart: {
    type: 'bar',
    table: 'schedule',
    x: 'period',
    y: ['flow', 'present'],
    title: 'Cash flows before and after discounting',
  },
  compute: ({ cost, flows, rate, midPeriod }) => {
    const r = rate / 100;
    const schedule = flows.map((flow, i) => {
      const factor = (1 + r) ** -(i + (midPeriod ? 0.5 : 1));
      return { period: i + 1, flow, factor, present: flow * factor };
    });
    const presentValue = sum(schedule.map((s) => s.present));
    const npv = presentValue - cost;
    return {
      npv,
      presentValue,
      undiscounted: sum(flows) - cost,
      index: cost > 0 ? presentValue / cost : null,
      verdict:
        Math.abs(npv) < 0.005
          ? 'Earns exactly the discount rate.'
          : npv > 0
            ? 'Adds value at this discount rate.'
            : 'Destroys value at this discount rate.',
      schedule,
    };
  },
  examples: [
    {
      title: 'Equipment purchase',
      inputs: { cost: 50000, flows: [12000, 15000, 18000, 18000, 16000], rate: 9 },
      outputs: {
        npv: 10684.23283,
        presentValue: 60684.23283,
        undiscounted: 29000,
        index: 1.213684657,
      },
    },
    {
      title: 'Spreadsheet documentation example',
      inputs: { cost: 0, flows: [-10000, 3000, 4200, 6800], rate: 10 },
      outputs: { npv: 1188.44 },
      tolerance: 0.01,
    },
    {
      title: 'Mid-period timing',
      inputs: { cost: 1000, flows: [600, 600], rate: 21, midPeriod: true },
      outputs: {
        npv: -3.756574005,
        presentValue: 996.243426,
        undiscounted: 200,
        index: 0.996243426,
      },
    },
    {
      title: 'No upfront cost',
      inputs: { cost: 0, flows: [-100, 300], rate: 5 },
      outputs: { npv: 176.8707483, presentValue: 176.8707483, undiscounted: 200, index: null },
    },
  ],
});

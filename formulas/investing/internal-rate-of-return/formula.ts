import { check, defineFormula, f, sum } from 'formulast';
import { ADVICE, axis, byPeriod, MAX, money, pct, perPeriod, times } from '../_shared/fields';
import { irrs, npvAt } from '../_shared/irr';

const PER_YEAR = { annually: 1, quarterly: 4, monthly: 12 };
const named = (label: string) => byPeriod(label, Object.keys(PER_YEAR));

export default defineFormula({
  title: 'Internal rate of return',
  summary: 'Finds the discount rate at which a series of cash flows breaks even.',
  about:
    'The internal rate of return (IRR) is the rate per period that makes the net present value of a project zero. List the cash flows in order, starting with today, with money paid out as negative numbers. The modified IRR assumes interim cash is reinvested at a rate you choose, which is often more realistic. Enter that hurdle rate per year; it is converted to match quarterly or monthly flows. When flows switch sign more than once there can be several IRRs; the one nearest 10% a year is shown and the others are listed. Rates from −99% to 10,000% per period are searched.',
  tags: [
    'irr',
    'mirr',
    'modified irr',
    'rate of return',
    'capital budgeting',
    'cash flow',
    'npv',
    'hurdle rate',
    'what return will i earn',
  ],
  equation:
    '0 = Σ CFₜ ÷ (1 + IRR)^t\nMIRR = (future value of inflows ÷ present value of outflows)^(1 ÷ n) − 1\nannual rate = (1 + IRR)^periods per year − 1\nhurdle per period = (1 + annual hurdle)^(1 ÷ periods per year) − 1',
  caution: ADVICE,
  inputs: {
    flows: f.list({
      label: 'Cash flows, starting today',
      help: 'Negative for money paid out. For example: -10000, 3000, 4200, 6800.',
      of: f.money({ label: 'Cash flow', min: -MAX, max: MAX }),
      min: 2,
      max: 100,
    }),
    frequency: f.choice({
      label: 'Each period is',
      default: 'annually',
      options: { annually: 'One year', quarterly: 'One quarter', monthly: 'One month' },
    }),
    hurdle: f.percent({
      label: 'Annual hurdle rate',
      min: -50,
      max: 100,
      default: 10,
      help: 'Per year, whatever the period. Used for NPV and as the financing and reinvestment rate in MIRR.',
    }),
  },
  outputs: {
    irr: f.percent({ label: 'IRR per period', decimals: 2, follows: named('IRR per {per}') }),
    annual: pct('Annualized IRR'),
    mirr: f.optional(
      f.percent({
        label: 'Modified IRR per period',
        decimals: 2,
        follows: named('Modified IRR per {per}'),
      }),
    ),
    npv: money('NPV at the hurdle rate'),
    net: money('Net cash'),
    multiple: times('Money multiple', 'Total inflows divided by total outflows.'),
    note: f.text({ label: 'Reading' }),
    profile: f.table({
      label: 'Profile of NPV',
      columns: {
        rate: f.percent({ label: 'Discount rate', decimals: 1, follows: named('Rate per {per}') }),
        value: money('NPV'),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'profile',
    x: 'rate',
    y: ['value'],
    title: 'NPV across discount rates',
  },
  compute: ({ flows, frequency, hurdle }) => {
    const inflow = sum(flows.filter((x) => x > 0));
    const outflow = -sum(flows.filter((x) => x < 0));
    check(
      inflow > 0 && outflow > 0,
      'Include at least one negative and one positive cash flow.',
      'flows',
    );
    const roots = irrs(flows);
    check(
      roots.length > 0,
      'The search found no IRR for these cash flows between −99% and 10,000% per period.',
      'flows',
    );
    const k = PER_YEAR[frequency];
    const usual = perPeriod(0.1, k);
    const irr = roots.reduce((a, b) => (Math.abs(b - usual) < Math.abs(a - usual) ? b : a));
    const h = perPeriod(hurdle / 100, k);
    const n = flows.length - 1;
    let fv = 0;
    let pv = 0;
    flows.forEach((x, t) => {
      if (x > 0) fv += x * (1 + h) ** (n - t);
      else pv -= x / (1 + h) ** t;
    });
    const mirr = (fv / pv) ** (1 / n) - 1;
    const npv = npvAt(flows, Math.log1p(h));
    const annual = (1 + irr) ** k - 1;
    const span = Math.max(0.05, Math.abs(irr) * 0.6);
    const lo = irr >= 0 ? 0 : Math.max(-0.95, irr - span);
    const hi = Math.max(irr + span, 0.1);
    const others = roots.filter((r) => r !== irr).map((r) => `${(r * 100).toFixed(2)}%`);
    return {
      irr: irr * 100,
      annual: annual * 100,
      mirr: Number.isFinite(mirr) ? mirr * 100 : null,
      npv,
      net: inflow - outflow,
      multiple: inflow / outflow,
      note: others.length
        ? `Several rates break even. Also ${others.join(', ')}. Rely on NPV here.`
        : irr > h
          ? 'Above the hurdle rate.'
          : 'At or below the hurdle rate.',
      profile: axis(lo, hi, -0.95).map((r) => ({
        rate: r * 100,
        value: npvAt(flows, Math.log1p(r)),
      })),
    };
  },
  examples: [
    {
      title: 'Five-year project',
      inputs: { flows: [-70000, 12000, 15000, 18000, 21000, 26000] },
      outputs: { irr: 8.66, mirr: 9.143437 },
      tolerance: 0.005,
    },
    {
      title: 'Spreadsheet MIRR example',
      inputs: { flows: [-120000, 39000, 30000, 21000, 37000, 46000], hurdle: 10 },
      outputs: {
        irr: 13.07355395,
        annual: 13.07355395,
        mirr: 11.75092587,
        npv: 9859.423412,
        net: 53000,
        multiple: 1.441666667,
      },
      tolerance: 0.001,
    },
    {
      title: 'Monthly flows',
      inputs: {
        flows: [-5000, 450, 450, 450, 450, 450, 450, 450, 450, 450, 450, 450, 450],
        frequency: 'monthly',
      },
      outputs: {
        irr: 1.204345678,
        annual: 15.4489364,
        mirr: 1.013608541,
        npv: 130.2195232,
        net: 400,
        multiple: 1.08,
        note: 'Above the hurdle rate.',
      },
      tolerance: 0.001,
    },
    {
      title: 'Quarterly flows, custom hurdle',
      inputs: { flows: [-10000, 3000, 3000, 3000, 3000], frequency: 'quarterly', hurdle: 12 },
      outputs: { irr: 7.713847295, mirr: 5.794713252, npv: 1185.047698 },
      tolerance: 0.001,
    },
    {
      title: 'Two sign changes',
      inputs: { flows: [-100, 230, -132] },
      outputs: { irr: 10, note: 'Several rates break even. Also 20.00%. Rely on NPV here.' },
      tolerance: 0.001,
    },
    {
      title: 'Two rates close together',
      inputs: { flows: [-1000, 2220, -1232] },
      outputs: { irr: 10, note: 'Several rates break even. Also 12.00%. Rely on NPV here.' },
      tolerance: 0.001,
    },
    {
      title: 'A losing project',
      inputs: { flows: [-1000, 300, 300, 300] },
      outputs: {
        irr: -5.088544137,
        annual: -5.088544137,
        mirr: -0.233879905,
        npv: -253.9444027,
        net: -100,
        multiple: 0.9,
      },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { flows: [100, 200] }, message: 'negative' },
    { inputs: { flows: [-100, 200, -300] }, message: 'no IRR' },
  ],
});

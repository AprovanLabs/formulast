import { check, defineFormula, f } from 'formulast';
import { amount, extra, money, owed, pct, times } from '../_shared/fields';

export default defineFormula({
  title: 'Operating leverage',
  summary: 'Shows how far operating income and net income move when sales rise or fall.',
  about:
    'Fixed costs stay put when sales change, so operating income swings by a larger percentage than sales do. The degree of operating leverage measures that multiple, and interest on debt adds a second multiple on the way to net income. Enter figures for one period, such as a year. The model assumes sales change through volume alone, with steady prices, unit costs, fixed costs, and interest. Tax applies at one flat rate to positive pretax income only, so a swing into a loss moves net income by more than the combined multiple suggests. Leverage is highest near break-even and has no useful meaning when current income is zero or negative.',
  tags: [
    'degree of operating leverage',
    'dol',
    'financial leverage',
    'dfl',
    'combined leverage',
    'total leverage',
    'fixed costs',
    'contribution margin',
    'ebit sensitivity',
    'how sales affect profit',
  ],
  equation:
    'contribution margin = sales − variable costs\noperating income = contribution margin − fixed costs\nDOL = contribution margin ÷ operating income\nDFL = operating income ÷ (operating income − interest)\nDTL = DOL × DFL\nchange in operating income % = DOL × change in sales %\nnet income = pretax income − tax rate × max(pretax income, 0)',
  sources: [
    {
      title:
        'OpenStax, Principles of Accounting, Volume 2, 3.5: Margin of safety and operating leverage',
      url: 'https://openstax.org/books/principles-managerial-accounting/pages/3-5-calculate-and-interpret-a-companys-margin-of-safety-and-operating-leverage',
    },
    {
      title: 'Corporate Finance Institute, Degree of total leverage',
      url: 'https://corporatefinanceinstitute.com/resources/accounting/degree-of-total-leverage/',
    },
  ],
  inputs: {
    sales: owed('Sales'),
    variable: amount('Variable costs', 'Total for the period at this level of sales.'),
    fixed: amount('Fixed operating costs', 'Leave out interest.'),
    change: f.percent({
      label: 'Change in sales',
      help: 'Use a negative number for a decline.',
      min: -100,
      max: 1000,
      default: 10,
      step: 1,
    }),
    interest: extra('Interest expense'),
    tax: f.percent({ label: 'Tax rate', min: 0, max: 99, default: 0, step: 1 }),
  },
  outputs: {
    dol: f.optional(times('Degree of operating leverage')),
    operatingChange: f.optional(pct('Change in operating income')),
    newOperating: money('New operating income'),
    dfl: f.optional(times('Degree of financial leverage')),
    dtl: f.optional(times('Degree of combined leverage')),
    netChange: f.optional(pct('Change in net income')),
    newNet: money('New net income'),
    breakEven: money('Break-even sales', 'Sales at which operating income is zero.'),
    note: f.optional(f.text({ label: 'Note' })),
    statement: f.table({
      label: 'Before and after',
      columns: {
        line: f.text({ label: 'Line' }),
        now: money('Now'),
        after: money('After'),
      },
    }),
  },
  compute: ({ sales, variable, fixed, change, interest, tax }) => {
    check(
      variable < sales,
      'Sales must exceed variable costs for each extra sale to add profit.',
      'variable',
    );
    const at = (k: number) => {
      const margin = (sales - variable) * k;
      const operating = margin - fixed;
      const pretax = operating - interest;
      const taxes = (Math.max(pretax, 0) * tax) / 100;
      return {
        sales: sales * k,
        variable: variable * k,
        margin,
        fixed,
        operating,
        interest,
        pretax,
        taxes,
        net: pretax - taxes,
      };
    };
    const a = at(1);
    const b = at(1 + change / 100);
    const move = (x: number, y: number) => (x > 0 ? ((y - x) / x) * 100 : null);
    const dol = a.operating > 0 ? a.margin / a.operating : null;
    const dfl = a.pretax > 0 ? a.operating / a.pretax : null;
    const lines: [keyof typeof a, string][] = [
      ['sales', 'Sales'],
      ['variable', 'Variable costs'],
      ['margin', 'Contribution margin'],
      ['fixed', 'Fixed costs'],
      ['operating', 'Operating income'],
      ['interest', 'Interest'],
      ['pretax', 'Pretax income'],
      ['taxes', 'Tax'],
      ['net', 'Net income'],
    ];
    return {
      dol,
      operatingChange: move(a.operating, b.operating),
      newOperating: b.operating,
      dfl,
      dtl: a.pretax > 0 ? a.margin / a.pretax : null,
      netChange: move(a.net, b.net),
      newNet: b.net,
      breakEven: (fixed * sales) / a.margin,
      note:
        dol === null
          ? 'Current operating income is zero or negative, so leverage ratios are not meaningful.'
          : dfl === null
            ? 'Interest absorbs all current operating income, so financial leverage is not meaningful.'
            : b.pretax < 0 && tax > 0
              ? 'Pretax income turns negative and no tax benefit is assumed on the loss.'
              : null,
      statement: lines.map(([k, line]) => ({ line, now: a[k], after: b[k] })),
    };
  },
  examples: [
    {
      title: 'Sales up 10% with debt',
      inputs: {
        sales: 2000000,
        variable: 1100000,
        fixed: 600000,
        change: 10,
        interest: 100000,
        tax: 25,
      },
      outputs: {
        dol: 3,
        operatingChange: 30,
        newOperating: 390000,
        dfl: 1.5,
        dtl: 4.5,
        netChange: 45,
        newNet: 217500,
        breakEven: 1333333.33333333,
        note: null,
      },
    },
    {
      title: 'Sales down 20% (OpenStax)',
      inputs: { sales: 250000, variable: 102000, fixed: 63000, change: -20 },
      outputs: { dol: 1.74117647, operatingChange: -34.82352941, newOperating: 55400, dfl: 1 },
    },
    {
      title: 'Heavier fixed costs (OpenStax)',
      inputs: { sales: 315000, variable: 105000, fixed: 125000, change: 10 },
      outputs: { dol: 2.47058824, operatingChange: 24.70588235, newOperating: 106000 },
    },
    {
      title: 'Downturn into a loss',
      inputs: {
        sales: 500000,
        variable: 200000,
        fixed: 250000,
        change: -30,
        interest: 20000,
        tax: 20,
      },
      outputs: {
        dol: 6,
        dtl: 10,
        operatingChange: -180,
        newOperating: -40000,
        netChange: -350,
        newNet: -60000,
        note: 'Pretax income turns negative and no tax benefit is assumed on the loss.',
      },
    },
    {
      title: 'Starting below break-even',
      inputs: { sales: 100000, variable: 60000, fixed: 50000, change: 50 },
      outputs: {
        dol: null,
        operatingChange: null,
        newOperating: 10000,
        netChange: null,
        breakEven: 125000,
      },
    },
  ],
  refusals: [
    { inputs: { sales: 1000, variable: 1200, fixed: 100 }, message: 'exceed variable costs' },
  ],
});

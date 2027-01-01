import { check, defineFormula, f } from 'formulast';
import { amount, extra, money, PERIOD_NAMES, PERIODS, pct, rate, TAX } from '../_shared/money';

export default defineFormula({
  title: 'Take-home pay',
  summary:
    'Estimates net pay per paycheck after income tax, payroll tax, and deductions at your rates.',
  about:
    'This works from flat effective rates you supply, so it fits any country. Pre-tax deductions such as retirement contributions reduce the pay subject to income tax. Payroll taxes like Social Security or national insurance are charged on gross pay, up to an optional yearly cap. Post-tax deductions come out last. For the income tax rate, use your average rate on taxable pay, which is lower than your top bracket.',
  tags: [
    'take home pay',
    'net pay',
    'paycheck',
    'salary after tax',
    'payroll',
    'net salary',
    'withholding',
    'wages',
    'what will my take home pay be',
  ],
  equation:
    'income tax = (gross − pre-tax deductions − allowance) × (national + local rate)\npayroll tax = min(gross, cap) × capped rate + gross × uncapped rate\nnet = gross − deductions − taxes',
  sources: [
    {
      title: 'IRS Tax Topic 751, Social Security and Medicare withholding rates',
      url: 'https://www.irs.gov/taxtopics/tc751',
    },
  ],
  caution: TAX,
  inputs: {
    salary: amount('Gross annual salary'),
    frequency: f.choice({ label: 'Paid', default: 'biweekly', options: PERIOD_NAMES }),
    incomeTax: rate('Effective income tax rate', { help: 'Average rate on taxable pay.' }),
    localTax: rate('State or local income tax rate', { default: 0 }),
    payrollTax: rate('Payroll tax rate', {
      max: 50,
      step: 0.1,
      help: 'For example 6.2% for US Social Security.',
    }),
    preTax: extra('Pre-tax deductions per year', { help: 'Retirement and benefit contributions.' }),
    allowance: extra('Tax-free allowance per year', {
      advanced: true,
      help: 'Such as a standard deduction.',
    }),
    cap: f.optional(f.money({ label: 'Payroll tax wage cap', min: 0, max: 1e10, advanced: true })),
    otherPayroll: rate('Uncapped payroll tax rate', {
      max: 50,
      step: 0.05,
      default: 0,
      advanced: true,
      help: 'For example 1.45% for US Medicare.',
    }),
    postTax: extra('Post-tax deductions per year', { advanced: true }),
  },
  outputs: {
    perCheck: money('Take-home pay per paycheck'),
    net: money('Take-home pay per year'),
    perMonth: money('Take-home pay per month'),
    taxes: money('Total tax per year'),
    income: money('Income tax'),
    local: money('State or local tax'),
    payroll: money('Payroll tax'),
    deductions: money('Deductions'),
    burden: pct('Tax as a share of gross pay', 1),
  },
  compute: (i) => {
    check(i.preTax <= i.salary, 'Pre-tax deductions cannot exceed salary.', 'preTax');
    check(
      i.incomeTax + i.localTax <= 100,
      'Income tax rates add up to more than 100%.',
      'localTax',
    );
    const taxable = Math.max(0, i.salary - i.preTax - i.allowance);
    const income = (taxable * i.incomeTax) / 100;
    const local = (taxable * i.localTax) / 100;
    const capped = i.cap === null ? i.salary : Math.min(i.salary, i.cap);
    const payroll = (capped * i.payrollTax + i.salary * i.otherPayroll) / 100;
    const taxes = income + local + payroll;
    const deductions = i.preTax + i.postTax;
    const net = i.salary - taxes - deductions;
    check(net >= 0, 'Taxes and deductions exceed the salary.', 'postTax');
    return {
      perCheck: net / PERIODS[i.frequency],
      net,
      perMonth: net / 12,
      taxes,
      income,
      local,
      payroll,
      deductions,
      burden: (taxes / i.salary) * 100,
    };
  },
  examples: [
    {
      title: 'US salary with 2027 payroll taxes',
      inputs: {
        salary: 80000,
        incomeTax: 13,
        localTax: 4,
        payrollTax: 6.2,
        otherPayroll: 1.45,
        cap: 192300,
        preTax: 4000,
        allowance: 16600,
      },
      outputs: {
        income: 7722,
        local: 2376,
        payroll: 6120,
        taxes: 16218,
        net: 59782,
        perCheck: 2299.3077,
      },
      tolerance: 0.001,
    },
    {
      title: 'Above the wage cap',
      inputs: {
        salary: 250000,
        frequency: 'monthly',
        incomeTax: 22,
        payrollTax: 6.2,
        otherPayroll: 1.45,
        cap: 192300,
      },
      outputs: { payroll: 15547.6, net: 179452.4 },
    },
    {
      title: 'Simple flat rates',
      inputs: { salary: 52000, frequency: 'weekly', incomeTax: 20, payrollTax: 5, postTax: 2600 },
      outputs: { net: 36400, perCheck: 700, burden: 25 },
    },
  ],
});

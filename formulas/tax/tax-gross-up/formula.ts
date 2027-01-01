import { check, defineFormula, f } from 'formulast';
import { amount, extra, MAX, money, pct, rate, TAX } from '../_shared/money';

const capped = { capped: true };

export default defineFormula({
  title: 'Tax gross-up',
  summary: 'Works out the gross pay or bonus needed to leave a target amount after withholding.',
  about:
    'Grossing up means the payer covers the tax so the recipient gets an agreed amount. Because tax is charged on the larger gross figure, adding the tax rate to the target falls short; you divide by the share the recipient keeps. In the US, bonuses are commonly withheld at a flat 22% federal rate (37% above $1 million of supplemental wages) plus 7.65% for Social Security and Medicare. If the payment crosses the Social Security wage cap, split that tax out under the capped option. Withholding is a prepayment, so the recipient’s final tax bill may differ.',
  tags: [
    'gross up',
    'gross-up',
    'net to gross',
    'bonus gross up',
    'supplemental wages',
    'withholding',
    'payroll',
    'take home pay',
    'gross pay for a net amount',
  ],
  equation:
    'gross = (net + fixed deductions) ÷ (1 − combined rate)\npast a cap: gross = (net + fixed deductions + capped rate × room left) ÷ (1 − uncapped rates)',
  sources: [
    {
      title: 'IRS Publication 15 (Circular E), Employer’s Tax Guide, section 7: Supplemental Wages',
      url: 'https://www.irs.gov/publications/p15',
    },
    {
      title: 'UC San Diego, How to Gross-Up a Payment',
      url: 'https://blink.ucsd.edu/finance/payroll/processes/grossup.html',
    },
  ],
  caution: TAX,
  inputs: {
    net: amount('Target net amount'),
    income: rate('Income tax withholding', {
      max: 90,
      step: 0.5,
      help: 'In the US, 22% is the usual flat rate on bonuses.',
    }),
    local: rate('State and local withholding', { max: 90, default: 0 }),
    payroll: rate('Payroll taxes', {
      max: 90,
      step: 0.05,
      default: 0,
      help: 'Such as 7.65% for US Social Security and Medicare.',
    }),
    capped: f.boolean({
      label: 'Add a tax that stops at a wage cap',
      default: false,
      help: 'For a payment that may cross a cap such as the Social Security wage base.',
    }),
    cappedRate: f.percent({
      label: 'Capped tax rate',
      min: 0,
      max: 90,
      step: 0.1,
      default: 6.2,
      when: capped,
      help: 'Leave this tax out of the payroll rate above.',
    }),
    room: f.optional(
      f.money({
        label: 'Wages left under the cap',
        min: 0,
        max: MAX,
        when: capped,
        help: 'The yearly cap minus wages already paid this year.',
      }),
    ),
    fixed: extra('Fixed after-tax deductions', {
      advanced: true,
      help: 'Flat amounts taken from the payment after tax.',
    }),
  },
  outputs: {
    gross: money('Gross payment needed'),
    tax: money('Total tax withheld'),
    effective: pct('Tax as a share of gross'),
    incomeTax: money('Income tax'),
    localTax: f.optional(money('State and local tax')),
    payrollTax: f.optional(money('Payroll taxes')),
    cappedTax: f.optional(money('Capped tax')),
    deductions: f.optional(money('Fixed deductions')),
  },
  compute: (i) => {
    const flat = (i.income + i.local + i.payroll) / 100;
    const c = i.capped ? i.cappedRate / 100 : 0;
    check(!i.capped || i.room !== null, 'Enter the wages left under the cap.', 'room');
    const room = i.capped ? (i.room ?? 0) : 0;
    const top = room > 0 ? flat + c : flat;
    check(top < 0.95, 'The combined tax rate must be below 95%. Lower one of the rates.', 'income');
    const need = i.net + i.fixed;
    let gross = need / (1 - flat - c);
    if (gross > room) gross = (need + c * room) / (1 - flat);
    const incomeTax = (gross * i.income) / 100;
    const localTax = (gross * i.local) / 100;
    const payrollTax = (gross * i.payroll) / 100;
    const cappedTax = Math.min(gross, room) * c;
    const tax = incomeTax + localTax + payrollTax + cappedTax;
    return {
      gross,
      tax,
      effective: (tax / gross) * 100,
      incomeTax,
      localTax: i.local > 0 ? localTax : null,
      payrollTax: i.payroll > 0 ? payrollTax : null,
      cappedTax: i.capped ? cappedTax : null,
      deductions: i.fixed > 0 ? i.fixed : null,
    };
  },
  examples: [
    {
      title: 'US bonus, 2027 withholding',
      inputs: { net: 5000, income: 22, local: 5, payroll: 7.65 },
      outputs: {
        gross: 7651.1094,
        tax: 2651.1094,
        effective: 34.65,
        incomeTax: 1683.2441,
        localTax: 382.5555,
        payrollTax: 585.3099,
        cappedTax: null,
      },
      tolerance: 0.001,
    },
    {
      title: 'UC San Diego example at 27%',
      inputs: { net: 5000, income: 22, local: 5 },
      outputs: { gross: 6849.32 },
      tolerance: 0.01,
    },
    {
      title: 'Crossing the Social Security cap',
      inputs: {
        net: 20000,
        income: 24,
        local: 6,
        payroll: 1.45,
        capped: true,
        cappedRate: 6.2,
        room: 10000,
      },
      outputs: { gross: 30080.2334, cappedTax: 620, tax: 10080.2334, effective: 33.5112 },
      tolerance: 0.001,
    },
    {
      title: 'With a fixed deduction',
      inputs: { net: 1000, income: 22, payroll: 7.65, fixed: 200 },
      outputs: { gross: 1705.7569, tax: 505.7569, deductions: 200 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { net: 1000, income: 60, local: 40 }, message: 'below 95%' },
    { inputs: { net: 1000, income: 22, capped: true }, message: 'left under the cap' },
  ],
});

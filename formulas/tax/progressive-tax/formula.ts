import { check, defineFormula, f } from 'formulast';
import { extra, MAX, money, pct, TAX } from '../_shared/money';

const US_2027 = [
  { over: 0, rate: 10 },
  { over: 12800, rate: 12 },
  { over: 52025, rate: 22 },
  { over: 109125, rate: 24 },
  { over: 208325, rate: 32 },
  { over: 264550, rate: 35 },
  { over: 661375, rate: 37 },
];

export default defineFormula({
  title: 'How much income tax do I owe across brackets?',
  summary:
    'Applies a table of tax brackets to income and reports the marginal and effective rates.',
  about:
    'In a progressive system each rate applies only to the slice of income inside its bracket, so moving into a higher bracket never raises the tax on income below it. Enter the threshold where each bracket starts and its rate. The first example uses 2027 US federal brackets for a single filer. Replace them with the table for your country, year, and filing status. Credits reduce the tax but not below zero.',
  tags: [
    'progressive tax',
    'income tax',
    'tax brackets',
    'marginal tax rate',
    'effective tax rate',
    'tax owed',
    'federal tax',
  ],
  equation:
    'taxable = income − deductions\ntax = Σ rate × income inside each bracket − credits\neffective rate = tax ÷ income',
  sources: [
    {
      title: 'IRS Revenue Procedure 2026-35, tax rate schedules for 2027',
      url: 'https://www.irs.gov/pub/irs-drop/rp-26-35.pdf',
    },
    {
      title: 'GOV.UK, Income Tax rates and Personal Allowances',
      url: 'https://www.gov.uk/income-tax-rates',
    },
  ],
  caution: TAX,
  inputs: {
    income: f.money({ label: 'Annual income', min: 0, max: MAX }),
    deductions: extra('Deductions and allowances'),
    brackets: f.table({
      label: 'Tax brackets',
      min: 1,
      max: 30,
      help: 'Taxable income above each threshold is taxed at that rate. Income below the first threshold is untaxed.',
      columns: {
        over: f.money({ label: 'Income over', min: 0, max: MAX }),
        rate: f.percent({ label: 'Rate', min: 0, max: 100 }),
      },
    }),
    credits: extra('Tax credits', { advanced: true }),
  },
  outputs: {
    tax: money('Income tax'),
    effective: pct('Effective rate on total income'),
    marginal: pct('Marginal rate', 2, 'The rate on the last unit of taxable income.'),
    taxable: money('Taxable income'),
    afterTax: money('Income after tax'),
    monthly: money('Tax per month'),
    headroom: f.optional(money('Room left in this bracket')),
    slices: f.table({
      label: 'Tax by bracket',
      columns: {
        from: money('Over'),
        rate: pct('Rate'),
        income: money('Income taxed'),
        tax: money('Tax'),
      },
    }),
  },
  compute: ({ income, deductions, brackets, credits }) => {
    const sorted = brackets.slice().sort((a, b) => a.over - b.over);
    for (let i = 1; i < sorted.length; i++)
      check(
        sorted[i].over > sorted[i - 1].over,
        'Two brackets start at the same income. Give each its own threshold.',
        'brackets',
      );
    const taxable = Math.max(0, income - deductions);
    let gross = 0;
    let marginal = 0;
    let headroom: number | null = null;
    const slices = sorted.map((b, i) => {
      const top = i + 1 < sorted.length ? sorted[i + 1].over : Infinity;
      const inside = Math.max(0, Math.min(taxable, top) - b.over);
      const tax = (inside * b.rate) / 100;
      gross += tax;
      if (taxable > b.over || (taxable === 0 && b.over === 0)) {
        marginal = b.rate;
        headroom = top === Infinity ? null : top - taxable;
      }
      return { from: b.over, rate: b.rate, income: inside, tax };
    });
    if (taxable <= sorted[0].over && sorted[0].over > 0) headroom = sorted[0].over - taxable;
    const tax = Math.max(0, gross - credits);
    return {
      tax,
      effective: income >= 0.01 ? (tax / income) * 100 : 0,
      marginal,
      taxable,
      afterTax: income - tax,
      monthly: tax / 12,
      headroom,
      slices,
    };
  },
  examples: [
    {
      title: 'US single filer, 2027',
      inputs: { income: 85000, deductions: 16600, brackets: US_2027 },
      outputs: {
        taxable: 68400,
        tax: 9589.5,
        marginal: 22,
        effective: 11.2818,
        afterTax: 75410.5,
        headroom: 40725,
      },
      tolerance: 0.001,
    },
    {
      title: 'US 2027 schedule at $264,550',
      inputs: { income: 264550, brackets: US_2027 },
      outputs: { tax: 60349, marginal: 32, headroom: 0 },
    },
    {
      title: 'UK 2026–27, with personal allowance',
      inputs: {
        income: 60270,
        deductions: 12570,
        brackets: [
          { over: 0, rate: 20 },
          { over: 37700, rate: 40 },
          { over: 125140, rate: 45 },
        ],
      },
      outputs: { tax: 11540, marginal: 40 },
    },
    {
      title: 'Credits exceed the tax',
      inputs: { income: 20000, credits: 5000, brackets: [{ over: 10000, rate: 10 }] },
      outputs: { tax: 0, effective: 0, headroom: null },
    },
  ],
  refusals: [
    {
      inputs: {
        income: 1000,
        brackets: [
          { over: 0, rate: 10 },
          { over: 0, rate: 20 },
        ],
      },
      message: 'same income',
    },
  ],
});

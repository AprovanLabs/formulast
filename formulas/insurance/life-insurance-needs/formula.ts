import { defineFormula, f } from 'formulast';
import { amount, extra, money, text } from '../_shared/fields';

export default defineFormula({
  title: 'Life insurance needs',
  summary:
    'Estimates how much life insurance would cover debts, lost income, and education after savings.',
  about:
    'This needs-based estimate, often called the DIME method, adds debts, income replacement, the mortgage, and education costs, then subtracts savings and cover you already have. Income replacement is the lump sum that pays out the yearly amount at the start of each year while the rest earns the return you enter. Use a return after inflation so payments keep their buying power, or zero for the simple multiple. Leave out assets your family would keep using, such as the home.',
  tags: [
    'how much life insurance',
    'dime method',
    'life cover',
    'income replacement',
    'life insurance calculator',
    'needs analysis',
    'death benefit',
    'term life',
  ],
  equation:
    'income fund = yearly income × Σ (1 + r)^−t for t = 0 … n − 1\nneed = debts + mortgage + income fund + education + final expenses − savings − existing cover',
  sources: [
    {
      title: 'NAIC, Life Insurance Buyer’s Guide',
      url: 'https://content.naic.org/sites/default/files/publication-lig-lp-consumer-life.pdf',
    },
  ],
  caution:
    'A rough planning figure, not financial advice. Taxes, survivor benefits, and changing family needs can alter the amount.',
  inputs: {
    income: amount('Yearly income to replace', 'What your dependents would need each year.'),
    years: f.integer({ label: 'Years of support', unit: 'years', min: 0, max: 60 }),
    debts: extra('Debts other than the mortgage'),
    mortgage: extra('Mortgage balance'),
    education: extra('Education costs', 'Total for all children, in today’s money.'),
    finalExpenses: extra('Funeral and final expenses'),
    savings: extra('Savings and investments available'),
    existing: extra('Existing life insurance'),
    growth: f.percent({
      label: 'Return on the payout after inflation',
      min: -5,
      max: 15,
      default: 2,
      step: 0.5,
    }),
  },
  outputs: {
    need: money('Additional cover needed'),
    total: money('Total need'),
    incomeFund: money('Fund to replace income'),
    offsets: money('Covered by savings and existing cover'),
    multiple: f.optional(
      f.number({ label: 'Cover as a multiple of yearly income', unit: '×', decimals: 1 }),
    ),
    surplus: f.optional(money('Surplus over the need')),
    parts: f.table({ label: 'Breakdown', columns: { item: text('Need'), value: money('Amount') } }),
  },
  compute: (i) => {
    const r = i.growth / 100;
    let factor = 0;
    for (let t = 0; t < i.years; t++) factor += (1 + r) ** -t;
    const incomeFund = i.income * factor;
    const parts = [
      { item: 'Income replacement', value: incomeFund },
      { item: 'Mortgage', value: i.mortgage },
      { item: 'Other debts', value: i.debts },
      { item: 'Education', value: i.education },
      { item: 'Final expenses', value: i.finalExpenses },
    ].filter((p) => p.value > 0);
    const total = incomeFund + i.mortgage + i.debts + i.education + i.finalExpenses;
    const offsets = i.savings + i.existing;
    const need = Math.max(0, total - offsets);
    return {
      need,
      total,
      incomeFund,
      offsets,
      multiple: i.income > 0 ? need / i.income : null,
      surplus: offsets > total ? offsets - total : null,
      parts,
    };
  },
  examples: [
    {
      title: 'Parent with a mortgage',
      inputs: {
        income: 60000,
        years: 15,
        debts: 20000,
        mortgage: 250000,
        education: 100000,
        finalExpenses: 15000,
        savings: 80000,
        existing: 150000,
      },
      outputs: { incomeFund: 786374.93, total: 1171374.93, need: 941374.93, offsets: 230000 },
      tolerance: 0.01,
    },
    {
      title: 'Simple DIME with no return',
      inputs: {
        income: 50000,
        years: 10,
        debts: 10000,
        mortgage: 200000,
        education: 100000,
        growth: 0,
      },
      outputs: { need: 810000, multiple: 16.2 },
    },
    {
      title: 'Already covered',
      inputs: { income: 30000, years: 5, growth: 0, savings: 100000, existing: 100000 },
      outputs: { need: 0, surplus: 50000 },
    },
  ],
});

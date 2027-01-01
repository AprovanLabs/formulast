import { check, defineFormula, f } from 'formulast';
import { dollars, maybe, need, percent } from '../_shared/valuation-risk';

const withState = { taxes: 'both' };

export default defineFormula({
  title: 'Tax-equivalent yield',
  summary:
    'Converts between a tax-free bond yield and the taxable yield that leaves the same income after tax.',
  about:
    'Tax-equivalent yield is what a fully taxable bond must pay to match a tax-exempt bond, such as a municipal bond, after income tax. The reverse gives the tax-exempt yield that matches a taxable one. Use your marginal federal rate, adding the 3.8% US net investment income tax if it applies to you. State tax matters when one of the bonds escapes it: most states tax interest on other states’ municipal bonds, and US Treasury interest is free of state tax. The comparison covers interest in a taxable account only. It leaves out credit risk, capital gains, market discount, and the alternative minimum tax.',
  tags: [
    'taxable equivalent yield',
    'tey',
    'municipal bond',
    'muni',
    'tax-free bond',
    'after-tax yield',
    'bonds',
    'fixed income',
    'are muni bonds worth it',
  ],
  equation:
    'after-tax yield = yield × (1 − tax on that bond)\ntaxable yield = tax-exempt yield × (1 − tax on exempt bond) ÷ (1 − tax on taxable bond)\ntax-exempt yield = taxable yield × (1 − tax on taxable bond) ÷ (1 − tax on exempt bond)\ncombined tax = federal + state, or federal + state × (1 − federal) when state tax is deducted',
  sources: [
    {
      title: 'MSRB, Understanding Taxable Municipal Bonds',
      url: 'https://www.msrb.org/Understanding-Taxable-Municipal-Bonds',
    },
    {
      title: 'Fidelity, State Tax Guide for Tax Year 2025 (state tax-equivalent yields)',
      url: 'https://www.fidelity.com/bin-public/060_www_fidelity_com/documents/fixed-income/fcm-state-tax-guide-for-tax-year-2025.pdf',
    },
    {
      title: 'IRS Topic 559, Net investment income tax',
      url: 'https://www.irs.gov/taxtopics/tc559',
    },
  ],
  caution:
    'A simplified comparison for education. It is not tax or investment advice, and your own tax situation may change the result.',
  inputs: {
    direction: f.choice({
      label: 'Yield you know',
      default: 'toTaxable',
      options: { toTaxable: 'Tax-exempt yield', toExempt: 'Taxable yield' },
    }),
    bondYield: f.percent({
      label: 'Tax-exempt yield',
      min: 0,
      max: 100,
      step: 0.05,
      follows: { direction: { toExempt: { label: 'Taxable yield' } } },
    }),
    federal: f.percent({
      label: 'Federal marginal tax rate',
      min: 0,
      max: 90,
      step: 0.1,
      help: 'Add 3.8 points if the US net investment income tax applies.',
    }),
    taxes: f.choice({
      label: 'Taxes to include',
      default: 'federal',
      options: { federal: 'Federal only', both: 'Federal and state' },
    }),
    state: f.optional(
      f.percent({
        label: 'State and local tax rate',
        min: 0,
        max: 50,
        step: 0.1,
        when: withState,
      }),
    ),
    exemptPaysState: f.boolean({
      label: 'Tax-exempt bond pays state tax',
      default: false,
      when: withState,
      help: 'Usually yes for a municipal bond from another state.',
    }),
    taxablePaysState: f.boolean({
      label: 'Taxable bond pays state tax',
      default: true,
      when: withState,
      help: 'Yes for corporate bonds and CDs, no for US Treasuries.',
    }),
    deduct: f.boolean({
      label: 'Deduct state tax from federal income',
      default: false,
      when: withState,
      advanced: true,
      help: 'Only if you itemize and are below any cap on that deduction.',
    }),
    amount: maybe('Amount invested', 0, { help: 'Optional, for yearly income after tax.' }),
  },
  outputs: {
    taxable: percent('Tax-equivalent yield', 3, 'What the taxable bond must pay before tax.'),
    taxFree: percent('Equivalent tax-exempt yield', 3),
    afterTax: percent('Yield kept after tax', 3),
    rate: percent('Combined tax on the taxable bond'),
    exemptRate: f.optional(percent('Tax on the tax-exempt bond')),
    income: f.optional(dollars('Yearly income after tax')),
  },
  headline: { direction: { toTaxable: 'taxable', toExempt: 'taxFree' } },
  compute: (i) => {
    const fed = i.federal / 100;
    const st =
      i.taxes === 'both' ? need(i.state, 'state', 'the state and local tax rate') / 100 : 0;
    const burden = i.deduct ? st * (1 - fed) : st;
    const onTaxable = fed + (i.taxablePaysState ? burden : 0);
    const onExempt = i.exemptPaysState ? burden : 0;
    check(onTaxable < 0.95, 'Combined tax must stay below 95%. Check the rates.', 'federal');
    const taxable =
      i.direction === 'toTaxable' ? (i.bondYield * (1 - onExempt)) / (1 - onTaxable) : i.bondYield;
    const taxFree =
      i.direction === 'toTaxable' ? i.bondYield : (i.bondYield * (1 - onTaxable)) / (1 - onExempt);
    const afterTax = taxFree * (1 - onExempt);
    return {
      taxable,
      taxFree,
      afterTax,
      rate: onTaxable * 100,
      exemptRate: onExempt > 0 ? onExempt * 100 : null,
      income: i.amount === null ? null : (i.amount * afterTax) / 100,
    };
  },
  examples: [
    {
      title: 'Municipal bond in the 32% bracket (2026)',
      inputs: { bondYield: 3.5, federal: 32, amount: 50000 },
      outputs: { taxable: 5.147058824, taxFree: 3.5, afterTax: 3.5, rate: 32, income: 1750 },
    },
    {
      title: 'MSRB example at 37%',
      inputs: { bondYield: 3, federal: 37 },
      outputs: { taxable: 4.76 },
      tolerance: 0.005,
    },
    {
      title: 'From a corporate bond yield',
      inputs: { direction: 'toExempt', bondYield: 5.2, federal: 24, amount: 20000 },
      outputs: { taxFree: 3.952, taxable: 5.2, afterTax: 3.952, income: 790.4 },
    },
    {
      title: 'In-state bond with state tax',
      inputs: { bondYield: 3, federal: 35, taxes: 'both', state: 6 },
      outputs: { taxable: 5.084745763, rate: 41, exemptRate: null },
    },
    {
      title: 'Out-of-state municipal bond',
      inputs: { bondYield: 3.2, federal: 35, taxes: 'both', state: 6, exemptPaysState: true },
      outputs: { taxable: 5.098305085, afterTax: 3.008, rate: 41, exemptRate: 6 },
    },
    {
      title: 'Treasury compared with a muni',
      inputs: {
        direction: 'toExempt',
        bondYield: 4.4,
        federal: 24,
        taxes: 'both',
        state: 5,
        taxablePaysState: false,
      },
      outputs: { taxFree: 3.344, rate: 24 },
    },
    {
      title: 'State tax deducted federally',
      inputs: { bondYield: 3, federal: 37, taxes: 'both', state: 8, deduct: true },
      outputs: { taxable: 5.175983437, rate: 42.04 },
    },
  ],
  refusals: [
    { inputs: { bondYield: 3, federal: 32, taxes: 'both' }, message: 'state and local' },
    {
      inputs: { bondYield: 3, federal: 70, taxes: 'both', state: 30 },
      message: 'below 95%',
    },
  ],
});

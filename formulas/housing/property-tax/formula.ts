import { defineFormula, f } from 'formulast';
import { amount, extra, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Property tax',
  summary:
    'Estimates the yearly and monthly property tax bill from a home’s value, exemptions, and a millage or percentage rate.',
  about:
    'Many places tax only a fraction of market value, called the assessed value. Georgia, for example, assesses at 40%. Exemptions such as a homestead exemption come off that assessed value, and the rate applies to what remains. One mill is $1 of tax per $1,000, so 25 mills equals 2.5%, or $2.50 per $100. Add together the rates of every county, city, and school district that taxes you. If an exemption covers only some of them, work out those levies separately. Flat charges and credits are applied after the rate.',
  tags: [
    'property tax',
    'millage rate',
    'mill rate',
    'real estate tax',
    'assessed value',
    'homestead exemption',
    'ad valorem',
    'escrow',
    'how much is my property tax',
  ],
  equation:
    'assessed value = value × assessment ratio\ntaxable value = max(0, assessed value − exemptions)\ntax = taxable value × mills ÷ 1,000, or × percent ÷ 100, or × rate per $100 ÷ 100\nbill = max(0, tax − credits) + flat charges',
  sources: [
    {
      title: 'Georgia Department of Revenue, Property Tax Millage Rates',
      url: 'https://dor.georgia.gov/local-government-services/digest-compliance/property-tax-millage-rates',
    },
  ],
  caution:
    'An estimate from the figures you enter. Local assessments, exemptions, and levies vary, and a sale can trigger reassessment. Confirm with your assessor or tax collector.',
  inputs: {
    value: amount('Property value', {
      help: 'Market value, or the assessed value if you leave the assessment ratio at 100%.',
    }),
    ratio: rate('Assessment ratio', {
      min: 0.1,
      step: 1,
      default: 100,
      help: 'Share of that value that is assessed. Use 100% if you entered the assessed value.',
    }),
    exemption: extra('Exemptions', {
      help: 'Dollar amount taken off the assessed value, such as a homestead exemption.',
    }),
    basis: f.choice({
      label: 'Rate is given as',
      default: 'mills',
      options: { mills: 'Mills (per $1,000)', percent: 'Percent', hundred: 'Per $100 of value' },
    }),
    taxRate: f.number({
      label: 'Tax rate',
      unit: 'mills',
      min: 0,
      max: 500,
      step: 0.1,
      follows: {
        basis: {
          percent: { unit: 'percent', max: 50, step: 0.01 },
          hundred: { unit: 'per $100', max: 50, step: 0.01 },
        },
      },
    }),
    exemptionShare: rate('Percentage exemption', {
      default: 0,
      step: 1,
      advanced: true,
      help: 'Share of the assessed value exempted, taken before the dollar exemption.',
    }),
    credits: extra('Tax credits', {
      advanced: true,
      help: 'Dollar credits that reduce the tax itself.',
    }),
    flat: extra('Flat charges per year', {
      advanced: true,
      help: 'Fixed fees and special assessments on the bill.',
    }),
    installments: f.integer({
      label: 'Installments per year',
      min: 1,
      max: 12,
      default: 2,
      advanced: true,
    }),
  },
  outputs: {
    yearly: money('Property tax per year'),
    monthly: money('Per month'),
    installment: money('Per installment'),
    assessed: money('Assessed value'),
    exempt: money('Value exempted'),
    taxable: money('Taxable value'),
    nominal: pct('Tax rate as a percent', 3),
    effective: pct('Effective rate on the property value', 3),
    saved: f.optional(money('Tax saved by exemptions')),
  },
  compute: (i) => {
    const r = i.basis === 'mills' ? i.taxRate / 1000 : i.taxRate / 100;
    const assessed = (i.value * i.ratio) / 100;
    const exempt = Math.min(assessed, (assessed * i.exemptionShare) / 100 + i.exemption);
    const taxable = assessed - exempt;
    const bill = (v: number) => Math.max(0, v * r - i.credits) + i.flat;
    const yearly = bill(taxable);
    return {
      yearly,
      monthly: yearly / 12,
      installment: yearly / i.installments,
      assessed,
      exempt,
      taxable,
      nominal: r * 100,
      effective: (yearly / i.value) * 100,
      saved: exempt > 0 ? bill(assessed) - yearly : null,
    };
  },
  examples: [
    {
      title: 'Millage with a homestead exemption',
      inputs: { value: 350000, exemption: 50000, taxRate: 18.5 },
      outputs: {
        taxable: 300000,
        yearly: 5550,
        monthly: 462.5,
        installment: 2775,
        nominal: 1.85,
        effective: 1.585714,
        saved: 925,
      },
    },
    {
      title: 'Georgia example at 40% assessment',
      inputs: { value: 100000, ratio: 40, taxRate: 25 },
      outputs: { assessed: 40000, yearly: 1000, effective: 1, saved: null },
    },
    {
      title: 'Percentage rate with flat charges',
      inputs: { value: 600000, exemption: 7000, basis: 'percent', taxRate: 1.15, flat: 400 },
      outputs: { taxable: 593000, yearly: 7219.5, monthly: 601.625 },
    },
    {
      title: 'Rate per $100 with a 20% exemption',
      inputs: {
        value: 400000,
        basis: 'hundred',
        taxRate: 2.1,
        exemptionShare: 20,
        exemption: 40000,
        credits: 200,
        installments: 4,
      },
      outputs: { exempt: 120000, taxable: 280000, yearly: 5680, installment: 1420, saved: 2520 },
    },
  ],
});

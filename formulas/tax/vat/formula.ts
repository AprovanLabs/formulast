import { defineFormula, f, gcd } from 'formulast';
import { consumptionTax, TAX } from '../_shared/money';

const num = (label: string) => f.number({ label, decimals: 2 });

/** The VAT fraction r/(100 + r) in lowest terms, for rates with up to two decimals. */
function fraction(rate: number) {
  const a = Math.round(rate * 100);
  if (Math.abs(a - rate * 100) > 1e-6)
    return `${((rate / (100 + rate)) * 100).toFixed(3)}% of the gross`;
  if (a === 0) return '0';
  const b = 10000 + a;
  const g = gcd(a, b);
  return `${a / g}/${b / g}`;
}

export default defineFormula({
  title: 'VAT',
  summary:
    'Adds VAT or GST to a net price, or removes it from a gross price, for one item or many.',
  about:
    'Value added tax and goods and services tax are charged on the net price. Shelf prices often already include them. The tax inside a gross price is the VAT fraction, rate ÷ (100 + rate), which is one sixth at the UK standard rate of 20%. Amounts carry no currency symbol, so use any currency. Rates differ by country and by kind of goods.',
  tags: [
    'vat',
    'gst',
    'value added tax',
    'reverse vat',
    'vat fraction',
    'gross to net',
    'sales tax',
    'iva',
    'mwst',
    'how do i add or remove vat',
  ],
  equation:
    'VAT = net × rate\ngross = net × (1 + rate)\nVAT inside gross = gross × rate ÷ (1 + rate)',
  sources: [
    {
      title: 'HMRC VAT guide (Notice 700), section 7.3.1: VAT fractions',
      url: 'https://www.gov.uk/guidance/vat-guide-notice-700',
    },
    { title: 'GOV.UK, VAT rates', url: 'https://www.gov.uk/vat-rates' },
  ],
  caution: TAX,
  inputs: {
    mode: f.choice({
      label: 'This price is',
      default: 'add',
      options: { add: 'Excluding VAT (add it)', remove: 'Including VAT (remove it)' },
    }),
    amount: f.number({
      label: 'Price per item excluding VAT',
      min: 0,
      max: 1e10,
      follows: { mode: { remove: { label: 'Price per item including VAT' } } },
    }),
    rate: f.percent({ label: 'VAT rate', min: 0, max: 100, step: 0.5 }),
    quantity: f.integer({ label: 'Quantity', min: 1, max: 1e6, default: 1 }),
  },
  outputs: {
    vat: num('VAT'),
    net: num('Net price, excluding VAT'),
    gross: num('Gross price, including VAT'),
    vatFraction: f.text({ label: 'VAT fraction of the gross' }),
    unitGross: num('Gross per item'),
  },
  compute: ({ amount, mode, rate, quantity }) => {
    const { net, tax, gross } = consumptionTax(amount * quantity, rate, mode === 'remove');
    return { vat: tax, net, gross, vatFraction: fraction(rate), unitGross: gross / quantity };
  },
  examples: [
    {
      title: 'UK standard rate, 20%',
      inputs: { amount: 250, rate: 20 },
      outputs: { vat: 50, gross: 300, vatFraction: '1/6' },
    },
    {
      title: 'Removing 20% VAT',
      inputs: { amount: 120, mode: 'remove', rate: 20 },
      outputs: { vat: 20, net: 100, gross: 120 },
    },
    {
      title: 'HMRC fraction at 17.5%',
      inputs: { amount: 47, mode: 'remove', rate: 17.5, quantity: 10 },
      outputs: { vat: 70, net: 400, vatFraction: '7/47', unitGross: 47 },
    },
    {
      title: 'Reduced rate of 5%',
      inputs: { amount: 80, rate: 5 },
      outputs: { vat: 4, vatFraction: '1/21' },
    },
  ],
});

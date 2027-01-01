import { check, defineFormula, f, round } from 'formulast';
import { consumptionTax, extra, MAX, money, pct, rate, TAX } from '../_shared/money';

export default defineFormula({
  title: 'Sales tax',
  summary: 'Adds sales tax to a price, or backs the tax out of a total that already includes it.',
  about:
    'US sales tax is usually a state rate plus county, city, and district rates. Enter them separately or put the combined rate in one field. To find the pre-tax price hidden in a receipt total, switch to extracting the tax. Subtracting the percentage from the total would give the wrong answer, because the tax was charged on the smaller pre-tax price. The tax is rounded to the nearest cent.',
  tags: [
    'sales tax',
    'reverse sales tax',
    'tax',
    'pre-tax price',
    'price with tax',
    'receipt',
    'local tax',
    'how much is the sales tax',
  ],
  equation:
    'adding: tax = price × rate\nextracting: pre-tax price = total ÷ (1 + rate), tax = total − pre-tax price',
  caution: TAX,
  inputs: {
    mode: f.choice({
      label: 'This amount is',
      default: 'add',
      options: { add: 'Before tax (add tax)', extract: 'After tax (extract tax)' },
    }),
    amount: f.money({
      label: 'Amount before tax',
      min: 0,
      max: MAX,
      follows: { mode: { extract: { label: 'Amount including tax' } } },
    }),
    stateRate: rate('State or combined rate', { max: 50, step: 0.125 }),
    localRate: rate('Local rate', { max: 50, step: 0.125, default: 0 }),
    exempt: extra('Exempt portion', {
      advanced: true,
      help: 'The part of the amount that is not taxed, such as groceries in some states.',
    }),
  },
  outputs: {
    total: money('Total with tax'),
    tax: money('Sales tax'),
    before: money('Price before tax'),
    combined: pct('Combined rate', 3),
  },
  headline: { mode: { extract: 'before' } },
  compute: ({ amount, mode, stateRate, localRate, exempt }) => {
    check(exempt <= amount, 'The exempt portion cannot exceed the amount.', 'exempt');
    const combined = stateRate + localRate;
    const included = mode === 'extract';
    const tax = round(consumptionTax(amount - exempt, combined, included).tax, 2);
    return included
      ? { total: amount, tax, before: round(amount - tax, 2), combined }
      : { total: round(amount + tax, 2), tax, before: amount, combined };
  },
  examples: [
    {
      title: 'State and city tax',
      inputs: { amount: 249.99, stateRate: 6.25, localRate: 2 },
      outputs: { tax: 20.62, total: 270.61, combined: 8.25 },
    },
    {
      title: 'Backing tax out of a receipt',
      inputs: { amount: 108, mode: 'extract', stateRate: 8 },
      outputs: { before: 100, tax: 8, total: 108 },
    },
    {
      title: 'Partly exempt basket',
      inputs: { amount: 150, stateRate: 7, exempt: 50 },
      outputs: { tax: 7, total: 157 },
    },
  ],
  refusals: [{ inputs: { amount: 10, stateRate: 5, exempt: 20 }, message: 'cannot exceed' }],
});

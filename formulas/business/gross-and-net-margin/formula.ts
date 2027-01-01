import { defineFormula, f } from 'formulast';
import { amount, extra, MAX, money, owed, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Profit margins',
  summary: 'Turns revenue and costs into gross, operating, and net profit margins.',
  about:
    'Profit margins show how much of each dollar of revenue survives at three stages. Gross margin is what remains after the direct cost of goods sold. Operating margin also subtracts overhead such as salaries, rent, and marketing. Net margin further subtracts interest and taxes. Enter a tax credit or net other income as a negative number. Healthy margins differ widely between industries.',
  tags: [
    'profit margins',
    'gross margin',
    'net margin',
    'operating margin',
    'profit margin',
    'profitability',
    'income statement',
    'cogs',
    'accounting',
    'how profitable is my business',
  ],
  equation:
    'gross profit = revenue − cost of goods sold\noperating profit = gross profit − operating expenses\nnet profit = operating profit − interest − taxes\nmargin = profit ÷ revenue × 100',
  inputs: {
    revenue: owed('Revenue'),
    cogs: amount('Cost of goods sold'),
    opex: amount('Operating expenses'),
    interest: extra('Interest expense'),
    taxes: f.money({ label: 'Taxes and other expenses', min: -MAX, max: MAX, default: 0 }),
  },
  outputs: {
    netMargin: pct('Net margin'),
    grossMargin: pct('Gross margin'),
    operatingMargin: pct('Operating margin'),
    gross: money('Gross profit'),
    operating: money('Operating profit'),
    net: money('Net profit'),
  },
  compute: ({ revenue, cogs, opex, interest, taxes }) => {
    const gross = revenue - cogs;
    const operating = gross - opex;
    const net = operating - interest - taxes;
    const m = (x: number) => (x / revenue) * 100;
    return {
      netMargin: m(net),
      grossMargin: m(gross),
      operatingMargin: m(operating),
      gross,
      operating,
      net,
    };
  },
  examples: [
    {
      title: 'Small retailer',
      inputs: { revenue: 800000, cogs: 480000, opex: 220000, interest: 10000, taxes: 18000 },
      outputs: {
        gross: 320000,
        operating: 100000,
        net: 72000,
        grossMargin: 40,
        operatingMargin: 12.5,
        netMargin: 9,
      },
    },
    {
      title: 'Operating loss',
      inputs: { revenue: 200000, cogs: 50000, opex: 200000, interest: 0, taxes: 0 },
      outputs: { net: -50000, netMargin: -25, grossMargin: 75 },
    },
  ],
});

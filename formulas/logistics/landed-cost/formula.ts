import { check, defineFormula, f, sum } from 'formulast';
import { cash, cashOut, currencyInput, fee } from '../_shared/currency';

export default defineFormula({
  title: 'Landed cost',
  summary:
    'Spreads freight, duty, and import fees across the products in a shipment to find the true unit cost.',
  about:
    'Landed cost is everything it takes to get goods to your door: the purchase price plus freight, insurance, customs duty, import tax, and handling fees. Shared charges are split across product lines by value, quantity, or a measure you supply, such as weight or volume. Duty is charged line by line, either on the goods alone, as in the United States, or on goods plus freight and insurance, as in the European Union and many other places. Import tax applies to goods, freight, insurance, and duty. Leave it at zero if you reclaim it. Duty rates depend on the tariff code and origin, so look them up for your goods.',
  tags: [
    'landed cost',
    'import cost',
    'customs duty',
    'tariff',
    'cost allocation',
    'unit cost',
    'cif',
    'fob',
    'how to calculate landed cost',
  ],
  equation:
    'duty = (goods [+ freight + insurance]) × duty rate\nimport tax = (goods + freight + insurance + duty) × tax rate\nlanded cost = goods + freight + insurance + duty + import tax + other fees',
  caution:
    'An estimate for costing. Customs authorities set the taxable value and the charges that belong in it.',
  inputs: {
    currency: currencyInput,
    lines: f.table({
      label: 'Products',
      help: 'Weight or volume is per unit, in any unit you like, and is needed only to split charges by it.',
      min: 1,
      max: 100,
      columns: {
        name: f.text({ label: 'Product', maxLength: 60, default: 'Product' }),
        quantity: f.integer({ label: 'Quantity', min: 1, max: 10000000 }),
        price: cash('Unit price'),
        dutyRate: f.percent({ label: 'Duty', min: 0, max: 500, default: 0 }),
        measure: f.optional(f.number({ label: 'Weight or volume', min: 0, max: 1e9 })),
      },
    }),
    freight: cash('Freight'),
    insurance: fee('Insurance'),
    other: fee('Other fees', 'Brokerage, port handling, and delivery.'),
    split: f.choice({
      label: 'Split shared charges by',
      default: 'value',
      options: { value: 'Value', quantity: 'Quantity', measure: 'Weight or volume' },
    }),
    basis: f.choice({
      label: 'Duty is charged on',
      default: 'goods',
      options: { goods: 'Goods only (FOB)', cif: 'Goods, freight, and insurance (CIF)' },
    }),
    taxRate: f.percent({
      label: 'Import tax or VAT',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    total: cashOut('Total landed cost'),
    goods: cashOut('Goods'),
    duty: cashOut('Duty'),
    tax: f.optional(cashOut('Import tax')),
    shared: cashOut('Freight, insurance, and fees'),
    uplift: f.percent({ label: 'Added on top of the purchase price', decimals: 1 }),
    average: cashOut('Average landed cost per unit'),
    breakdown: f.table({
      label: 'By product',
      columns: {
        name: f.text({ label: 'Product' }),
        unitCost: cashOut('Per unit'),
        lineCost: cashOut('Line total'),
        charges: cashOut('Shared charges'),
        duty: cashOut('Duty'),
        tax: f.optional(cashOut('Tax')),
        uplift: f.optional(f.percent({ label: 'Uplift', decimals: 1 })),
      },
    }),
  },
  compute: ({ lines, freight, insurance, other, split, basis, taxRate }) => {
    const values = lines.map((l) => l.quantity * l.price);
    const goods = sum(values);
    check(goods > 0, 'Enter a price for at least one product.', 'lines');
    if (split === 'measure')
      check(
        lines.every((l) => l.measure !== null),
        'Enter a weight or volume on every line, or split charges another way.',
        'lines',
      );
    const weights = lines.map((l, k) =>
      split === 'value' ? values[k] : split === 'quantity' ? l.quantity : l.quantity * l.measure!,
    );
    const whole = sum(weights);
    check(whole > 0, 'The weights or volumes add up to zero.', 'lines');
    const rows = lines.map((l, k) => {
      const s = weights[k] / whole;
      const moved = (freight + insurance) * s;
      const duty = ((values[k] + (basis === 'cif' ? moved : 0)) * l.dutyRate) / 100;
      const tax = ((values[k] + moved + duty) * taxRate) / 100;
      const charges = moved + other * s;
      const lineCost = values[k] + charges + duty + tax;
      return {
        name: l.name,
        unitCost: lineCost / l.quantity,
        lineCost,
        charges,
        duty,
        tax: taxRate ? tax : null,
        uplift: values[k] ? (100 * (lineCost - values[k])) / values[k] : null,
      };
    });
    const total = sum(rows.map((r) => r.lineCost));
    return {
      total,
      goods,
      duty: sum(rows.map((r) => r.duty)),
      tax: taxRate ? sum(rows.map((r) => r.tax ?? 0)) : null,
      shared: freight + insurance + other,
      uplift: (100 * (total - goods)) / goods,
      average: total / sum(lines.map((l) => l.quantity)),
      breakdown: rows,
    };
  },
  examples: [
    {
      title: 'Two products split by value',
      inputs: {
        lines: [
          { name: 'Mugs', quantity: 500, price: 12, dutyRate: 5 },
          { name: 'Kettles', quantity: 200, price: 30, dutyRate: 10 },
        ],
        freight: 1800,
        insurance: 100,
        other: 450,
      },
      outputs: {
        total: 15250,
        goods: 12000,
        duty: 900,
        uplift: 27.08333333,
        breakdown: [{ unitCost: 14.95 }, { unitCost: 38.875 }],
      },
    },
    {
      title: 'CIF duty and VAT, split by weight',
      inputs: {
        currency: 'EUR',
        lines: [
          { name: 'Chairs', quantity: 100, price: 50, dutyRate: 4, measure: 10 },
          { name: 'Cushions', quantity: 300, price: 20, dutyRate: 0, measure: 1 },
        ],
        freight: 1200,
        insurance: 50,
        other: 300,
        split: 'measure',
        basis: 'cif',
        taxRate: 20,
      },
      outputs: {
        total: 15286.15385,
        duty: 238.4615385,
        tax: 2497.692308,
        uplift: 38.96503497,
        breakdown: [{ unitCost: 76.707692 }, { unitCost: 25.384615 }],
      },
    },
    {
      title: 'One product split by quantity',
      inputs: {
        lines: [{ name: 'Lamps', quantity: 400, price: 25, dutyRate: 3 }],
        freight: 1000,
        split: 'quantity',
      },
      outputs: { total: 11300, average: 28.25, duty: 300 },
    },
  ],
  refusals: [
    {
      inputs: { lines: [{ quantity: 10, price: 5 }], freight: 100, split: 'measure' },
      message: 'weight or volume',
    },
  ],
});

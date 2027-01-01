import { defineFormula, f } from 'formulast';

export default defineFormula({
  title: '3D print cost',
  summary:
    'Adds up filament, electricity, machine wear, and labor for a 3D print and suggests a selling price.',
  about:
    'Take the filament weight and print time from your slicer. Material is usually the largest share for hobby prints, while electricity is small: desktop filament printers often average 50–150 W. Machine wear spreads the printer’s price and upkeep over its expected hours of use. A failure allowance raises the cost to cover prints that go wrong. Add labor and a markup when pricing prints for sale.',
  tags: [
    '3d printing',
    'filament cost',
    'print cost',
    'pla',
    'slicer',
    'maker',
    'how much does a 3d print cost',
  ],
  equation:
    'material = grams × spool price ÷ spool weight\nelectricity = watts ÷ 1000 × hours × price per kWh\nwear = hours × (printer cost ÷ lifetime hours)\ncost = (material + electricity + wear) ÷ (1 − failure rate) + labor\nprice = cost × (1 + markup)',
  inputs: {
    grams: f.number({ label: 'Filament used', unit: 'g', min: 0.1, max: 100000 }),
    hours: f.number({ label: 'Print time', unit: 'h', min: 0, max: 10000 }),
    spoolPrice: f.money({ label: 'Spool price', min: 0, max: 100000 }),
    spoolWeight: f.number({ label: 'Spool weight', unit: 'g', min: 1, max: 100000, default: 1000 }),
    watts: f.number({
      label: 'Average printer power',
      unit: 'W',
      min: 0,
      max: 20000,
      default: 120,
    }),
    kwhPrice: f.money({ label: 'Electricity price per kWh', min: 0, max: 100, default: 0.17 }),
    printerCost: f.money({
      label: 'Printer and upkeep cost',
      min: 0,
      max: 1e7,
      default: 0,
      advanced: true,
    }),
    lifetime: f.number({
      label: 'Printer lifetime',
      unit: 'h',
      min: 1,
      max: 1e6,
      default: 5000,
      advanced: true,
    }),
    failure: f.percent({ label: 'Failure rate', min: 0, max: 90, default: 0, advanced: true }),
    labor: f.money({
      label: 'Labor and other costs',
      min: 0,
      max: 1e6,
      default: 0,
      advanced: true,
    }),
    markup: f.percent({ label: 'Markup', min: 0, max: 10000, default: 0, advanced: true }),
    quantity: f.integer({
      label: 'Number of prints',
      min: 1,
      max: 100000,
      default: 1,
      advanced: true,
    }),
  },
  outputs: {
    cost: f.money({ label: 'Cost per print' }),
    material: f.money({ label: 'Filament' }),
    electricity: f.money({ label: 'Electricity' }),
    wear: f.money({ label: 'Machine wear' }),
    failures: f.money({ label: 'Failure allowance' }),
    other: f.money({ label: 'Labor and other' }),
    price: f.optional(f.money({ label: 'Selling price per print' })),
    batchCost: f.optional(f.money({ label: 'Cost for all prints' })),
    batchPrice: f.optional(f.money({ label: 'Price for all prints' })),
  },
  compute: (i) => {
    const material = (i.grams * i.spoolPrice) / i.spoolWeight;
    const electricity = (i.watts / 1000) * i.hours * i.kwhPrice;
    const wear = (i.hours * i.printerCost) / i.lifetime;
    const run = material + electricity + wear;
    const failures = run / (1 - i.failure / 100) - run;
    const cost = run + failures + i.labor;
    const price = i.markup > 0 ? cost * (1 + i.markup / 100) : null;
    return {
      cost,
      material,
      electricity,
      wear,
      failures,
      other: i.labor,
      price,
      batchCost: i.quantity > 1 ? cost * i.quantity : null,
      batchPrice: i.quantity > 1 && price !== null ? price * i.quantity : null,
    };
  },
  examples: [
    {
      title: 'Small PLA part',
      inputs: { grams: 50, hours: 3, spoolPrice: 20 },
      outputs: { material: 1, electricity: 0.0612, cost: 1.0612 },
    },
    {
      title: 'Pricing a batch for sale',
      inputs: {
        grams: 200,
        hours: 10,
        spoolPrice: 25,
        watts: 150,
        kwhPrice: 0.2,
        printerCost: 1000,
        lifetime: 2000,
        failure: 20,
        labor: 5,
        markup: 50,
        quantity: 10,
      },
      outputs: {
        cost: 17.875,
        failures: 2.575,
        price: 26.8125,
        batchCost: 178.75,
        batchPrice: 268.125,
      },
    },
  ],
});

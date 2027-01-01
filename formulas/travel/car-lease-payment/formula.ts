import { check, defineFormula, f } from 'formulast';

export default defineFormula({
  title: 'Car lease payment',
  summary: 'Breaks a monthly car lease payment into depreciation, finance charge, and tax.',
  about:
    'A lease payment covers the value the car is expected to lose during the term plus a finance charge. Dealers quote that charge as a money factor; multiply it by 2,400 for an approximate APR. Fees are rolled into the lease and the down payment reduces it. Tax is applied to each monthly payment, as in many US states. Some places tax the full price up front instead.',
  tags: [
    'car lease',
    'auto lease',
    'money factor',
    'residual value',
    'capitalized cost',
    'lease payment',
    'vehicle lease',
    'how much will my lease cost',
  ],
  equation:
    'cap cost = price + fees − down payment\ndepreciation = (cap cost − residual) ÷ months\nfinance charge = (cap cost + residual) × money factor\nAPR ≈ money factor × 2400',
  sources: [
    {
      title: 'Federal Reserve Board, Keys to Vehicle Leasing: A Consumer Guide',
      url: 'https://www.federalreserve.gov/pubs/leasing/',
    },
  ],
  caution:
    'An estimate. Taxes, fees, and mileage charges vary by lender and location, so check the lease disclosure.',
  inputs: {
    msrp: f.money({ label: 'Sticker price (MSRP)', min: 1000, max: 1e7 }),
    price: f.money({ label: 'Negotiated price', min: 1000, max: 1e7 }),
    residualPercent: f.percent({
      label: 'Residual value',
      min: 1,
      max: 100,
      help: 'As a percentage of MSRP.',
    }),
    months: f.integer({ label: 'Term', unit: 'months', min: 6, max: 84, default: 36 }),
    moneyFactor: f.number({
      label: 'Money factor',
      min: 0,
      max: 0.02,
      step: 0.0001,
      help: 'For example 0.0025. Divide an APR by 2,400 to get it.',
    }),
    down: f.money({ label: 'Down payment and trade-in', min: 0, max: 1e7, default: 0 }),
    fees: f.money({ label: 'Fees added to the lease', min: 0, max: 1e6, default: 0 }),
    taxRate: f.percent({ label: 'Tax on payments', min: 0, max: 30, default: 0 }),
  },
  outputs: {
    payment: f.money({ label: 'Monthly payment' }),
    depreciation: f.money({ label: 'Depreciation per month' }),
    finance: f.money({ label: 'Finance charge per month' }),
    tax: f.money({ label: 'Tax per month' }),
    capCost: f.money({ label: 'Adjusted capitalized cost' }),
    residual: f.money({ label: 'Residual value' }),
    apr: f.percent({ label: 'Equivalent APR', decimals: 2 }),
    totalCost: f.money({
      label: 'Total cost of the lease',
      help: 'All payments plus the down payment.',
    }),
    effectiveMonthly: f.money({
      label: 'Effective monthly cost',
      help: 'Total cost spread over the term.',
    }),
  },
  compute: ({ msrp, price, residualPercent, months, moneyFactor, down, fees, taxRate }) => {
    const capCost = price + fees - down;
    const residual = (msrp * residualPercent) / 100;
    check(
      capCost >= residual,
      'The amount financed is below the residual value. Lower the down payment or check the residual.',
      'down',
    );
    const depreciation = (capCost - residual) / months;
    const finance = (capCost + residual) * moneyFactor;
    const tax = ((depreciation + finance) * taxRate) / 100;
    const payment = depreciation + finance + tax;
    const totalCost = payment * months + down;
    return {
      payment,
      depreciation,
      finance,
      tax,
      capCost,
      residual,
      apr: moneyFactor * 2400,
      totalCost,
      effectiveMonthly: totalCost / months,
    };
  },
  examples: [
    {
      title: 'Three-year lease',
      inputs: {
        msrp: 40000,
        price: 38000,
        residualPercent: 60,
        months: 36,
        moneyFactor: 0.0025,
        down: 2000,
        fees: 800,
        taxRate: 8,
      },
      // cap 36800, residual 24000, dep 355.5556, fin 152, tax 40.6044
      outputs: {
        capCost: 36800,
        residual: 24000,
        depreciation: 355.5556,
        finance: 152,
        tax: 40.6044,
        payment: 548.16,
        apr: 6,
        totalCost: 21733.76,
      },
      tolerance: 0.001,
    },
    {
      title: 'Nothing down, no tax',
      inputs: { msrp: 30000, price: 30000, residualPercent: 50, months: 30, moneyFactor: 0.002 },
      outputs: { depreciation: 500, finance: 90, payment: 590, apr: 4.8, effectiveMonthly: 590 },
    },
  ],
  refusals: [
    {
      inputs: { msrp: 30000, price: 30000, residualPercent: 60, moneyFactor: 0.002, down: 20000 },
      message: 'below the residual',
    },
  ],
});

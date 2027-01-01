import { defineFormula, f, sum } from 'formulast';

const PER_YEAR = { once: 0, weekly: 52, monthly: 12, quarterly: 4, yearly: 1 };

export default defineFormula({
  title: 'Pet ownership cost',
  summary: 'Adds up itemized pet expenses into first-year, yearly, and lifetime costs.',
  about:
    'List what your pet will cost and how often each expense comes up. One-time costs, such as an adoption fee, spaying or neutering, and a crate, count only in the first year. Recurring costs are converted to a yearly figure, counting 52 weeks or 12 months, and apply in full from the first year. The lifetime total can include a yearly rise in prices. The dog and cat examples use the ASPCA’s 2021 estimates, which leave out adoption fees and emergencies, so replace them with local prices. The ASPCA lists professional grooming and dental care as special costs without saying how often they occur. The examples charge them every year, which puts recurring cost above the ASPCA’s annual totals of $1,391 for a dog and $1,149 for a cat. Change or remove those rows to suit your pet.',
  tags: [
    'cost of owning a dog',
    'cost of owning a cat',
    'pet budget',
    'how much does a pet cost',
    'pet expenses',
    'lifetime cost of a pet',
    'adoption',
    'pet care',
  ],
  equation:
    'yearly cost = Σ recurring expense × times per year\nfirst year = one-time costs + yearly cost\ncost in year n = yearly cost × (1 + yearly rise)ⁿ⁻¹\nlifetime cost = one-time costs + Σ cost in each year',
  sources: [
    {
      title: 'ASPCA, Cutting Pet Care Costs (2021 update)',
      url: 'https://www.aspca.org/pet-care/general-pet-care/cutting-pet-care-costs',
    },
  ],
  inputs: {
    expenses: f.table({
      label: 'Expenses',
      min: 1,
      max: 60,
      columns: {
        item: f.text({ label: 'Expense', maxLength: 60 }),
        cost: f.money({ label: 'Cost', min: 0, max: 1e7 }),
        every: f.choice({
          label: 'How often',
          options: {
            once: 'Once',
            weekly: 'Weekly',
            monthly: 'Monthly',
            quarterly: 'Quarterly',
            yearly: 'Yearly',
          },
          default: 'monthly',
        }),
      },
    }),
    years: f.integer({ label: 'Years with the pet', unit: 'years', min: 1, max: 80, default: 12 }),
    rise: f.percent({
      label: 'Yearly rise in recurring costs',
      min: 0,
      max: 25,
      step: 0.5,
      default: 0,
      advanced: true,
    }),
  },
  outputs: {
    firstYear: f.money({ label: 'First-year cost' }),
    yearly: f.money({ label: 'Recurring cost per year' }),
    monthly: f.money({ label: 'Recurring cost per month' }),
    oneTime: f.money({ label: 'One-time costs' }),
    lifetime: f.money({ label: 'Total over all years' }),
    lastYear: f.optional(f.money({ label: 'Recurring cost in the last year' })),
    breakdown: f.table({
      label: 'First year by expense',
      columns: {
        item: f.text({ label: 'Expense' }),
        amount: f.money({ label: 'First year' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  compute: ({ expenses, years, rise }) => {
    const rows = expenses.map((e, i) => ({
      item: e.item.trim() || `Expense ${i + 1}`,
      once: e.every === 'once',
      amount: e.every === 'once' ? e.cost : e.cost * PER_YEAR[e.every],
      i,
    }));
    const oneTime = sum(rows.filter((r) => r.once).map((r) => r.amount));
    const yearly = sum(rows.filter((r) => !r.once).map((r) => r.amount));
    const firstYear = oneTime + yearly;
    let lifetime = oneTime;
    let cost = yearly;
    for (let n = 1; n <= years; n++) {
      cost = yearly * (1 + rise / 100) ** (n - 1);
      lifetime += cost;
    }
    rows.sort((a, b) => b.amount - a.amount || a.i - b.i);
    return {
      firstYear,
      yearly,
      monthly: yearly / 12,
      oneTime,
      lifetime,
      lastYear: rise > 0 && years > 1 ? cost : null,
      breakdown: rows.map((r) => ({
        item: r.item,
        amount: r.amount,
        share: firstYear > 0 ? (r.amount / firstYear) * 100 : 0,
      })),
    };
  },
  examples: [
    {
      title: 'Dog, ASPCA 2021, special costs yearly',
      inputs: {
        expenses: [
          { item: 'Food', cost: 300, every: 'yearly' },
          { item: 'Routine vet care', cost: 225, every: 'yearly' },
          { item: 'Preventive medication', cost: 185, every: 'yearly' },
          { item: 'Health insurance', cost: 516, every: 'yearly' },
          { item: 'Toys and treats', cost: 97, every: 'yearly' },
          { item: 'Boarding, license, grooming supplies', cost: 68, every: 'yearly' },
          { item: 'Professional grooming (special cost)', cost: 300, every: 'yearly' },
          { item: 'Dental care (special cost)', cost: 500, every: 'yearly' },
          { item: 'Spay or neuter', cost: 300, every: 'once' },
          { item: 'Initial vet care and microchip', cost: 320, every: 'once' },
          { item: 'Training', cost: 200, every: 'once' },
          { item: 'Collar, carrier, crate, and tools', cost: 210, every: 'once' },
        ],
      },
      outputs: { firstYear: 3221, oneTime: 1030, yearly: 2191, lifetime: 27322 },
    },
    {
      title: 'Cat, ASPCA 2021, special costs yearly',
      inputs: {
        years: 15,
        expenses: [
          { item: 'Food', cost: 225, every: 'yearly' },
          { item: 'Routine vet care', cost: 160, every: 'yearly' },
          { item: 'Preventive medication', cost: 140, every: 'yearly' },
          { item: 'Litter', cost: 150, every: 'yearly' },
          { item: 'Health insurance', cost: 348, every: 'yearly' },
          { item: 'Toys, treats, and other', cost: 126, every: 'yearly' },
          { item: 'Dental care (special cost)', cost: 300, every: 'yearly' },
          { item: 'Spay or neuter', cost: 150, every: 'once' },
          { item: 'Initial vet care and microchip', cost: 195, every: 'once' },
          { item: 'Supplies', cost: 110, every: 'once' },
        ],
      },
      outputs: {
        firstYear: 1904,
        oneTime: 455,
        yearly: 1449,
        monthly: 120.75,
        lifetime: 22190,
      },
    },
    {
      title: 'Mixed schedules with rising prices',
      inputs: {
        years: 10,
        rise: 4,
        expenses: [
          { item: 'Dog walker', cost: 20, every: 'weekly' },
          { item: 'Food', cost: 60, every: 'monthly' },
          { item: 'Grooming', cost: 90, every: 'quarterly' },
          { item: 'Vet checkup', cost: 200, every: 'yearly' },
          { item: 'Adoption fee', cost: 150, every: 'once' },
          { item: 'Supplies', cost: 400, every: 'once' },
        ],
      },
      outputs: {
        firstYear: 2870,
        yearly: 2320,
        lifetime: 28404.1685,
        lastYear: 3302.0834,
        breakdown: [
          { item: 'Dog walker', amount: 1040 },
          { item: 'Food', amount: 720 },
          { item: 'Supplies', amount: 400 },
          { item: 'Grooming', amount: 360 },
          { item: 'Vet checkup', amount: 200 },
          { item: 'Adoption fee', amount: 150 },
        ],
      },
      tolerance: 0.001,
    },
  ],
});

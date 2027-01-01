import { defineFormula, f } from 'formulast';
import { amount, extra, money, rate, TAX } from '../_shared/money';

export default defineFormula({
  title: 'Freelance hourly rate',
  summary:
    'Finds the freelance rate that covers your target income, taxes, expenses, and unbilled time.',
  about:
    'A freelance rate has to be well above an employee’s hourly wage. It must also pay for taxes, health cover, retirement saving, equipment, holidays, and the hours spent finding clients and doing admin. Start from the income you want to keep, gross it up for tax, add yearly costs, and divide by the hours you can actually bill. Many freelancers bill only half to three quarters of their working time. If you earn the full revenue, any safety buffer is extra profit, so the tax set-aside covers it too.',
  tags: [
    'freelance rate',
    'hourly rate',
    'day rate',
    'consulting rate',
    'contractor rate',
    'pricing',
    'billable hours',
    'self employed',
    'what rate should i charge',
    'as a freelancer',
  ],
  equation:
    'profit needed = target take-home ÷ (1 − tax rate)\nrevenue needed = (profit needed + expenses) × (1 + buffer)\nbillable hours = hours per week × weeks worked × billable share\nrate = revenue needed ÷ billable hours\ntax set-aside = (revenue needed − expenses) × tax rate',
  caution: TAX,
  inputs: {
    target: amount('Target take-home income per year'),
    taxRate: rate('Overall tax rate on profit', {
      max: 80,
      step: 1,
      help: 'Income and self-employment tax combined.',
    }),
    expenses: extra('Business expenses per year'),
    benefits: extra('Insurance and retirement per year', {
      help: 'Costs an employer would normally share.',
    }),
    hours: f.number({
      label: 'Hours worked per week',
      unit: 'hours',
      min: 1,
      max: 100,
      default: 40,
    }),
    weeksOff: f.number({ label: 'Weeks off per year', unit: 'weeks', min: 0, max: 50, default: 5 }),
    billable: rate('Share of hours you can bill', { min: 5, step: 5, default: 65 }),
    buffer: rate('Safety buffer', {
      step: 5,
      default: 0,
      advanced: true,
      help: 'Extra for slow months and late payers.',
    }),
    dayLength: f.number({
      label: 'Hours in a billable day',
      unit: 'hours',
      min: 1,
      max: 24,
      default: 8,
      advanced: true,
    }),
  },
  outputs: {
    hourly: money('Hourly rate to charge'),
    daily: money('Day rate'),
    weekly: money('Revenue per working week'),
    revenue: money('Revenue needed per year'),
    taxes: money('Set aside for tax per year', 'If you earn the full revenue, buffer included.'),
    billableHours: f.number({ label: 'Billable hours per year', unit: 'hours', decimals: 0 }),
    perWeek: f.number({ label: 'Billable hours per week', unit: 'hours', decimals: 1 }),
  },
  compute: (i) => {
    const profit = i.target / (1 - i.taxRate / 100);
    const costs = i.expenses + i.benefits;
    const revenue = (profit + costs) * (1 + i.buffer / 100);
    const weeks = 52 - i.weeksOff;
    const perWeek = (i.hours * i.billable) / 100;
    const billableHours = perWeek * weeks;
    const hourly = revenue / billableHours;
    return {
      hourly,
      daily: hourly * i.dayLength,
      weekly: revenue / weeks,
      revenue,
      taxes: ((revenue - costs) * i.taxRate) / 100,
      billableHours,
      perWeek,
    };
  },
  examples: [
    {
      title: 'Independent designer',
      inputs: { target: 70000, taxRate: 30, expenses: 6000, benefits: 14000 },
      outputs: {
        revenue: 120000,
        taxes: 30000,
        billableHours: 1222,
        perWeek: 26,
        hourly: 98.1997,
        daily: 785.5974,
      },
      tolerance: 0.001,
    },
    {
      title: 'Round numbers with a buffer',
      inputs: {
        target: 60000,
        taxRate: 25,
        expenses: 20000,
        benefits: 0,
        hours: 25,
        weeksOff: 2,
        billable: 80,
        buffer: 10,
      },
      outputs: {
        revenue: 110000,
        taxes: 22500,
        billableHours: 1000,
        hourly: 110,
        daily: 880,
        weekly: 2200,
      },
    },
  ],
});

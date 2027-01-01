import { check, defineFormula, f } from 'formulast';
import { amount, clean, extra, MAX, money, pct } from '../_shared/money';

export default defineFormula({
  title: 'Net effective rent',
  summary:
    'Finds the true monthly cost of a lease after free months and other concessions are spread over its term.',
  about:
    'Listings often advertise a net effective rent, which averages free months and move-in credits across the whole lease. It is a fair way to compare offers of different lengths. In most leases you still pay the full gross rent in every month that isn’t free, and renewals usually start from that figure. Some landlords also ask for concessions back if you leave early. Count the free months inside the lease term. Leave out refundable deposits. This is a simple average and ignores when during the lease each payment falls.',
  tags: [
    'net effective rent',
    'effective rent',
    'gross rent',
    'free month',
    'rent concession',
    'move in special',
    'lease',
    'apartment',
    'rent',
    'what is net effective rent',
  ],
  equation:
    'concessions = gross rent × free months + other concessions\nnet effective rent = (gross rent × months − concessions) ÷ months\nmonthly cost with fees = net effective rent + monthly fees + one-time fees ÷ months',
  sources: [
    {
      title: 'HUD Notice PIH 2020-19, Rent Reasonableness',
      url: 'https://www.hud.gov/sites/default/files/OCHCO/documents/2020-19pihn.pdf',
    },
  ],
  inputs: {
    rent: amount('Gross monthly rent', { help: 'The rent written in the lease.' }),
    months: f.integer({
      label: 'Lease term',
      unit: 'months',
      min: 1,
      max: 120,
      default: 12,
      help: 'Including any free months.',
    }),
    free: f.number({
      label: 'Free months',
      unit: 'months',
      min: 0,
      max: 120,
      step: 0.5,
      default: 0,
    }),
    credit: extra('Other concessions', {
      help: 'One-time rent credits, gift cards, or cash back.',
    }),
    monthlyFees: extra('Required fees per month', {
      advanced: true,
      help: 'Amenity, trash, or similar fees charged every month, free months included.',
    }),
    oneTimeFees: extra('One-time fees', {
      advanced: true,
      help: 'Nonrefundable application, admin, or broker fees.',
    }),
    compare: f.optional(
      f.money({
        label: 'Another offer’s monthly rent',
        min: 1,
        max: MAX,
        advanced: true,
        help: 'Optional rent with no concessions, compared with this net effective rent.',
      }),
    ),
  },
  outputs: {
    effective: money('Net effective rent'),
    savings: money('Saved per month'),
    discount: pct('Discount off gross rent', 1),
    concessions: money('Total concessions'),
    total: money('Total rent over the lease'),
    paidMonths: f.number({ label: 'Months of rent paid', unit: 'months' }),
    withFees: f.optional(money('Monthly cost with fees')),
    difference: f.optional(
      money('Saved per month against the other offer', 'Negative when the other offer is cheaper.'),
    ),
  },
  compute: (i) => {
    check(i.free <= i.months, 'Free months can’t be more than the lease term.', 'free');
    const gross = i.rent * i.months;
    const concessions = i.rent * i.free + i.credit;
    check(
      concessions <= gross * (1 + 1e-12),
      'Concessions add up to more than the rent for the whole lease. Lower them or check the term.',
      'credit',
    );
    const total = Math.max(0, clean(gross - concessions, gross));
    const effective = total / i.months;
    const fees = i.monthlyFees + i.oneTimeFees / i.months;
    return {
      effective,
      savings: i.rent - effective,
      discount: ((i.rent - effective) / i.rent) * 100,
      concessions,
      total,
      paidMonths: i.months - i.free,
      withFees: fees > 0 ? effective + fees : null,
      difference: i.compare === null ? null : i.compare - effective,
    };
  },
  examples: [
    {
      title: 'Two months free on a 14-month lease',
      inputs: { rent: 3500, months: 14, free: 2 },
      outputs: {
        effective: 3000,
        savings: 500,
        discount: 14.285714,
        concessions: 7000,
        total: 42000,
        paidMonths: 12,
        withFees: null,
      },
    },
    {
      title: 'HUD example: $100 off for two months',
      inputs: { rent: 800, credit: 200 },
      outputs: { effective: 783, total: 9400 },
      tolerance: 0.5,
    },
    {
      title: 'Half a month free plus a gift card',
      inputs: {
        rent: 2400,
        free: 0.5,
        credit: 600,
        monthlyFees: 75,
        oneTimeFees: 300,
        compare: 2300,
      },
      outputs: {
        effective: 2250,
        discount: 6.25,
        concessions: 1800,
        paidMonths: 11.5,
        withFees: 2350,
        difference: 50,
      },
    },
  ],
  refusals: [
    { inputs: { rent: 2000, months: 6, free: 8 }, message: 'more than the lease term' },
    { inputs: { rent: 1000, free: 11, credit: 2000 }, message: 'more than the rent' },
  ],
});

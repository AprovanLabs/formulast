import { check, defineFormula, f } from 'formulast';
import { extra, money } from '../_shared/money';

const km = { unit: { km: { unit: 'km' } } };
const perUnit = (what: string) => ({ unit: { km: { label: `${what} per km` } } });
const tiered = { tiered: true };

export default defineFormula({
  title: 'Mileage reimbursement',
  summary:
    'Totals the reimbursement for a log of trips at a rate per mile or kilometer that you supply.',
  about:
    'Employers and tax authorities often pay for business driving in a personal vehicle at a set rate per mile or kilometer. Enter the rate that applies to your trips, since official rates change, sometimes mid-year: the US business rate went from 72.5 cents to 76 cents a mile on July 1, 2026. Some systems, including those in the UK and Canada, pay a lower rate after a yearly distance threshold. For those, turn on the second tier and enter the distance already claimed this year. Trips are counted in the order listed. Ordinary commuting usually doesn’t qualify.',
  tags: [
    'mileage reimbursement',
    'mileage rate',
    'mileage deduction',
    'irs mileage rate',
    'business miles',
    'trip log',
    'kilometre allowance',
    'travel expenses',
    'how much mileage can i claim',
  ],
  equation:
    'distance = one-way distance × (2 if round trip) × times driven\nreimbursement = distance in first tier × rate + distance beyond threshold × second rate + other expenses',
  sources: [
    {
      title: 'IRS, Standard mileage rates',
      url: 'https://www.irs.gov/tax-professionals/standard-mileage-rates',
    },
    {
      title: 'GOV.UK, Travel: mileage and fuel rates and allowances',
      url: 'https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances/travel-mileage-and-fuel-rates-and-allowances',
    },
    {
      title: 'Canada Revenue Agency, Automobile or motor vehicle allowances and reimbursements',
      url: 'https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/benefits-allowances/automobile/automobile-motor-vehicle-allowances.html',
    },
  ],
  caution:
    'An estimate from the rate you enter, not tax advice. Check the current rate and eligibility rules with your employer or tax authority.',
  inputs: {
    unit: f.choice({
      label: 'Distance unit',
      default: 'mi',
      options: { mi: 'Miles', km: 'Kilometers' },
    }),
    rate: f.money({
      label: 'Rate per mile',
      min: 0,
      max: 1000,
      step: 0.005,
      decimals: 3,
      follows: perUnit('Rate'),
      help: 'In currency units, so 76 cents is 0.76.',
    }),
    trips: f.table({
      label: 'Trip log',
      min: 1,
      max: 200,
      columns: {
        trip: f.optional(f.text({ label: 'Trip', maxLength: 80 })),
        distance: f.number({
          label: 'One way',
          unit: 'mi',
          min: 0,
          max: 1e6,
          follows: km,
        }),
        roundTrip: f.boolean({ label: 'Round trip', default: false }),
        times: f.integer({ label: 'Times', min: 1, max: 1000, default: 1 }),
      },
    }),
    expenses: extra('Tolls, parking, and other expenses'),
    tiered: f.boolean({ label: 'Rate changes after a threshold', default: false }),
    threshold: f.optional(
      f.number({
        label: 'Threshold',
        unit: 'mi',
        min: 0,
        max: 1e7,
        when: tiered,
        follows: km,
        help: 'Total distance for the year at which the second rate starts.',
      }),
    ),
    secondRate: f.optional(
      f.money({
        label: 'Second rate per mile',
        min: 0,
        max: 1000,
        step: 0.005,
        decimals: 3,
        when: tiered,
        follows: perUnit('Second rate'),
      }),
    ),
    prior: f.number({
      label: 'Distance already claimed this year',
      unit: 'mi',
      min: 0,
      max: 1e7,
      default: 0,
      when: tiered,
      follows: km,
    }),
  },
  outputs: {
    total: money('Total reimbursement'),
    distance: f.number({ label: 'Total distance', unit: 'mi', decimals: 1, follows: km }),
    mileage: money('Mileage pay'),
    other: f.optional(money('Other expenses')),
    beyond: f.optional(
      f.number({ label: 'Distance at the second rate', unit: 'mi', decimals: 1, follows: km }),
    ),
    average: f.optional(
      f.money({ label: 'Average pay per mile', decimals: 3, follows: perUnit('Average pay') }),
    ),
    log: f.table({
      label: 'Pay by trip',
      columns: {
        name: f.text({ label: 'Trip' }),
        driven: f.number({ label: 'Distance', unit: 'mi', decimals: 1, follows: km }),
        pay: money('Pay'),
      },
    }),
  },
  compute: (i) => {
    check(
      !i.tiered || i.threshold !== null,
      'Enter the threshold where the rate changes.',
      'threshold',
    );
    check(
      !i.tiered || i.secondRate !== null,
      'Enter the rate that applies past the threshold.',
      'secondRate',
    );
    const limit = i.tiered ? i.threshold! : Number.POSITIVE_INFINITY;
    const second = i.tiered ? i.secondRate! : i.rate;
    let used = i.tiered ? i.prior : 0;
    let distance = 0;
    let mileage = 0;
    let beyond = 0;
    const log = i.trips.map((t, n) => {
      const driven = t.distance * (t.roundTrip ? 2 : 1) * t.times;
      const low = Math.min(driven, Math.max(0, limit - used));
      const high = driven - low;
      const pay = low * i.rate + high * second;
      used += driven;
      distance += driven;
      beyond += high;
      mileage += pay;
      return { name: t.trip?.trim() || `Trip ${n + 1}`, driven, pay };
    });
    return {
      total: mileage + i.expenses,
      distance,
      mileage,
      other: i.expenses > 0 ? i.expenses : null,
      beyond: i.tiered ? beyond : null,
      average: i.tiered && distance > 0 ? mileage / distance : null,
      log,
    };
  },
  examples: [
    {
      title: 'US business trips, late 2026 rate',
      inputs: {
        rate: 0.76,
        trips: [
          { trip: 'Client visit', distance: 42, roundTrip: true, times: 3 },
          { trip: 'Supply run', distance: 18 },
          { trip: 'Conference', distance: 115, roundTrip: true },
        ],
        expenses: 36,
      },
      outputs: {
        distance: 500,
        mileage: 380,
        total: 416,
        beyond: null,
        log: [
          { driven: 252, pay: 191.52 },
          { driven: 18, pay: 13.68 },
          { driven: 230, pay: 174.8 },
        ],
      },
    },
    {
      title: 'Canada 2026, crossing 5,000 km',
      inputs: {
        unit: 'km',
        rate: 0.73,
        trips: [
          { trip: 'Site inspections', distance: 60, roundTrip: true, times: 5 },
          { trip: 'Regional office', distance: 200 },
        ],
        tiered: true,
        threshold: 5000,
        secondRate: 0.67,
        prior: 4600,
      },
      outputs: {
        distance: 800,
        beyond: 400,
        total: 560,
        average: 0.7,
        log: [{ pay: 426 }, { pay: 134 }],
      },
    },
    {
      title: 'Already past a 10,000-mile threshold',
      inputs: {
        rate: 0.55,
        trips: [{ distance: 150, roundTrip: true, times: 4 }],
        tiered: true,
        threshold: 10000,
        secondRate: 0.25,
        prior: 10500,
      },
      outputs: { distance: 1200, beyond: 1200, total: 300, log: [{ name: 'Trip 1', pay: 300 }] },
    },
  ],
  refusals: [
    {
      inputs: { rate: 0.5, trips: [{ distance: 10 }], tiered: true, secondRate: 0.3 },
      message: 'threshold',
    },
    {
      inputs: { rate: 0.5, trips: [{ distance: 10 }], tiered: true, threshold: 100 },
      message: 'past the threshold',
    },
  ],
});

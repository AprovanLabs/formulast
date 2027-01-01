import { defineFormula, f, sum } from 'formulast';
import { byUnits, extra, money, unitsInput } from '../_shared/units';

const u = byUnits('us');
const per = (label: string, km: string, help?: string, advanced?: boolean) =>
  f.money({
    label,
    help,
    min: 0,
    max: 1000,
    default: 0,
    advanced,
    follows: { units: { metric: { label: km } } },
  });
const out = (label: string, km: string, help?: string) =>
  f.money({ label, help, follows: { units: { metric: { label: km } } } });

export default defineFormula({
  title: 'Trucking cost per mile',
  summary:
    'Adds up fixed and running costs to find what each mile costs and the rate a load must pay.',
  about:
    'Owner-operators and small fleets use cost per mile to judge whether a load is worth taking. Fixed costs, such as the truck payment and insurance, are spread over all the miles driven in a month. Fuel, maintenance, and driver pay are added for each mile. Because empty miles earn nothing, the cost per loaded mile is higher, and that is the break-even rate to compare with an offer. The rate needed leaves the profit margin you choose as a share of revenue. Include your own wage as driver pay so that profit is truly profit.',
  tags: [
    'cost per mile',
    'trucking cost',
    'owner operator',
    'cost per km',
    'deadhead',
    'break even rate',
    'truck operating cost',
    'how much does it cost per mile',
  ],
  equation:
    'cost per mile = fixed costs ÷ miles driven + fuel price ÷ fuel economy + other costs per mile\ncost per loaded mile = cost per mile ÷ (1 − empty share)\nrate needed = cost per loaded mile ÷ (1 − margin)',
  inputs: {
    units: unitsInput('us', 'km, L', 'mi, gal'),
    distance: u.size(
      'Distance driven per month',
      'km',
      'mi',
      1,
      10000000,
      'Loaded and empty miles together.',
    ),
    empty: f.percent({
      label: 'Share driven empty',
      min: 0,
      max: 90,
      default: 15,
      help: 'Deadhead miles as a share of all miles.',
    }),
    payment: money('Truck and trailer payment per month'),
    insurance: money('Insurance per month'),
    overhead: extra(
      'Other fixed costs per month',
      'Permits, parking, phone, software, and accounting.',
    ),
    fuelPrice: f.money({
      label: 'Fuel price per gallon',
      min: 0,
      max: 1000,
      follows: { units: { metric: { label: 'Fuel price per liter' } } },
    }),
    economy: f.number({
      label: 'Fuel economy',
      unit: 'mpg',
      min: 1,
      max: 100,
      follows: { units: { metric: { label: 'Fuel use', unit: 'L/100 km' } } },
    }),
    driver: per('Driver pay per mile', 'Driver pay per km'),
    upkeep: per('Maintenance and tires per mile', 'Maintenance and tires per km'),
    otherVar: per(
      'Tolls and other costs per mile',
      'Tolls and other costs per km',
      undefined,
      true,
    ),
    margin: f.percent({
      label: 'Target profit margin',
      min: 0,
      max: 90,
      default: 10,
      advanced: true,
    }),
    trip: f.optional(
      f.number({
        label: 'Length of a trip',
        ...u.unit('km', 'mi'),
        min: 1,
        max: 100000,
        advanced: true,
        help: 'Optional. Adds the cost of one trip, empty miles included.',
      }),
    ),
  },
  outputs: {
    perMile: out('Cost per mile', 'Cost per km'),
    perLoadedMile: out('Break-even rate per loaded mile', 'Break-even rate per loaded km'),
    rateNeeded: out(
      'Rate per loaded mile for target margin',
      'Rate per loaded km for target margin',
    ),
    fixedPerMile: out('Fixed cost per mile', 'Fixed cost per km'),
    fuelPerMile: out('Fuel cost per mile', 'Fuel cost per km'),
    variablePerMile: out('All running costs per mile', 'All running costs per km'),
    monthly: f.money({ label: 'Total cost per month' }),
    revenue: f.money({ label: 'Revenue needed per month' }),
    tripCost: f.optional(f.money({ label: 'Cost of the trip' })),
    parts: f.table({
      label: 'Monthly costs',
      columns: {
        item: f.text({ label: 'Item' }),
        cost: f.money({ label: 'Per month' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
      },
    }),
  },
  chart: { type: 'bar', table: 'parts', x: 'item', y: ['cost'], title: 'Monthly costs' },
  compute: (i) => {
    const fuel = i.units === 'us' ? i.fuelPrice / i.economy : (i.fuelPrice * i.economy) / 100;
    const fixed = (i.payment + i.insurance + i.overhead) / i.distance;
    const variable = fuel + i.driver + i.upkeep + i.otherVar;
    const perMile = fixed + variable;
    const loaded = perMile / (1 - i.empty / 100);
    const rate = loaded / (1 - i.margin / 100);
    const monthly = perMile * i.distance;
    const items: [string, number][] = [
      ['Fuel', fuel * i.distance],
      ['Driver pay', i.driver * i.distance],
      ['Payments', i.payment],
      ['Maintenance', i.upkeep * i.distance],
      ['Insurance', i.insurance],
      ['Other fixed', i.overhead],
      ['Other running', i.otherVar * i.distance],
    ];
    const total = sum(items.map((x) => x[1]));
    return {
      perMile,
      perLoadedMile: loaded,
      rateNeeded: rate,
      fixedPerMile: fixed,
      fuelPerMile: fuel,
      variablePerMile: variable,
      monthly,
      revenue: monthly / (1 - i.margin / 100),
      tripCost: i.trip === null ? null : perMile * i.trip,
      parts: items
        .filter((x) => x[1] > 0)
        .map(([item, cost]) => ({ item, cost, share: (100 * cost) / total })),
    };
  },
  examples: [
    {
      title: 'Owner-operator',
      inputs: {
        distance: 10000,
        payment: 2500,
        insurance: 1200,
        overhead: 800,
        fuelPrice: 3.9,
        economy: 6.5,
        driver: 0.6,
        upkeep: 0.2,
        otherVar: 0.15,
      },
      outputs: {
        perMile: 2.0,
        perLoadedMile: 2.352941176,
        monthly: 20000,
        fixedPerMile: 0.45,
        variablePerMile: 1.55,
        fuelPerMile: 0.6,
        rateNeeded: 2.614379085,
      },
    },
    {
      title: 'Costs in kilometers',
      inputs: {
        units: 'metric',
        distance: 12000,
        empty: 20,
        payment: 3000,
        insurance: 1500,
        fuelPrice: 1.7,
        economy: 30,
        upkeep: 0.15,
        trip: 800,
      },
      outputs: { perMile: 1.035, perLoadedMile: 1.29375, fuelPerMile: 0.51, tripCost: 828 },
    },
  ],
});

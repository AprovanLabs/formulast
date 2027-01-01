import { check, defineFormula, f } from 'formulast';
import { duration, need, PHAK } from '../_shared/flight';

const U = { liters: ['L', 'L/h'], kg: ['kg', 'kg/h'], lb: ['lb', 'lb/h'] };
const unit = (n = 0) => ({
  units: Object.fromEntries(Object.entries(U).map(([k, v]) => [k, { unit: v[n] }])),
});

export default defineFormula({
  title: 'Flight fuel plan',
  summary:
    'Adds up trip, alternate, and reserve fuel for a flight and shows the endurance on board.',
  about:
    'Build the fuel required from the time en route and the average burn, then add taxi, contingency, a diversion to an alternate, and a final reserve. Enter the usable fuel aboard to see the surplus and total endurance. Choose a reserve that meets the rules for your flight; US day VFR asks for 30 minutes and night or IFR for 45. Every part burns at the same average rate, so raise that rate or the taxi allowance to cover a long climb.',
  tags: [
    'fuel burn',
    'fuel reserve',
    'endurance',
    'avgas',
    'block fuel',
    'flight planning',
    'how much fuel do i need',
  ],
  equation:
    'trip = time × burn rate\nrequired = taxi + trip × (1 + contingency) + (alternate + reserve) × burn rate + extra\nendurance = (on board − taxi) ÷ burn rate',
  sources: [
    PHAK,
    {
      title: '14 CFR 91.151 and 91.167, fuel requirements',
      url: 'https://www.ecfr.gov/current/title-14/chapter-I/subchapter-F/part-91/subpart-B',
    },
  ],
  caution:
    'Required reserves depend on the rules you fly under. Check them, confirm usable fuel yourself, and carry more than the minimum when conditions are uncertain.',
  inputs: {
    units: f.choice({
      label: 'Fuel units',
      default: 'gallons',
      options: { gallons: 'US gallons', liters: 'Liters', kg: 'Kilograms', lb: 'Pounds' },
    }),
    burn: f.number({
      label: 'Average fuel burn',
      unit: 'gal/h',
      min: 0.1,
      max: 100000,
      follows: unit(1),
    }),
    by: f.choice({
      label: 'Trip given as',
      default: 'time',
      options: { time: 'Time en route', distance: 'Distance and ground speed' },
    }),
    minutes: f.optional(
      f.number({ label: 'Time en route', unit: 'min', min: 1, max: 3000, when: { by: 'time' } }),
    ),
    distance: f.optional(
      f.number({ label: 'Distance', unit: 'nmi', min: 1, max: 15000, when: { by: 'distance' } }),
    ),
    groundSpeed: f.optional(
      f.number({ label: 'Ground speed', unit: 'kt', min: 20, max: 1500, when: { by: 'distance' } }),
    ),
    reserve: f.number({ label: 'Final reserve', unit: 'min', min: 0, max: 300, default: 45 }),
    alternate: f.number({ label: 'Time to alternate', unit: 'min', min: 0, max: 600, default: 0 }),
    taxi: f.number({
      label: 'Taxi and run-up fuel',
      unit: 'gal',
      min: 0,
      max: 20000,
      default: 0,
      follows: unit(),
    }),
    contingency: f.percent({
      label: 'Contingency on trip fuel',
      min: 0,
      max: 100,
      default: 0,
      advanced: true,
    }),
    extra: f.number({
      label: 'Extra fuel',
      unit: 'gal',
      min: 0,
      max: 500000,
      default: 0,
      advanced: true,
      follows: unit(),
    }),
    onBoard: f.optional(
      f.number({ label: 'Usable fuel on board', unit: 'gal', min: 0, max: 1e6, follows: unit() }),
    ),
  },
  outputs: {
    required: f.number({ label: 'Fuel required', unit: 'gal', decimals: 1, follows: unit() }),
    trip: f.number({ label: 'Trip fuel', unit: 'gal', decimals: 1, follows: unit() }),
    tripTime: f.text({ label: 'Time en route' }),
    reserveFuel: f.number({ label: 'Reserve fuel', unit: 'gal', decimals: 1, follows: unit() }),
    alternateFuel: f.optional(
      f.number({ label: 'Alternate fuel', unit: 'gal', decimals: 1, follows: unit() }),
    ),
    contingencyFuel: f.optional(
      f.number({ label: 'Contingency fuel', unit: 'gal', decimals: 1, follows: unit() }),
    ),
    surplus: f.optional(
      f.number({
        label: 'Fuel beyond what is required',
        unit: 'gal',
        decimals: 1,
        follows: unit(),
        help: 'Negative is a shortfall.',
      }),
    ),
    atLanding: f.optional(
      f.number({ label: 'Fuel left at destination', unit: 'gal', decimals: 1, follows: unit() }),
    ),
    endurance: f.optional(f.text({ label: 'Endurance after taxi' })),
    enduranceMinutes: f.optional(
      f.number({ label: 'Endurance in minutes', unit: 'min', decimals: 0 }),
    ),
  },
  compute: (i) => {
    const mins =
      i.by === 'time'
        ? need(i.minutes, 'minutes', 'the time en route')
        : (need(i.distance, 'distance', 'the distance') /
            need(i.groundSpeed, 'groundSpeed', 'the ground speed')) *
          60;
    const use = (m: number) => (m / 60) * i.burn;
    const trip = use(mins);
    const cont = (trip * i.contingency) / 100;
    const alt = use(i.alternate);
    const reserveFuel = use(i.reserve);
    const required = i.taxi + trip + cont + alt + reserveFuel + i.extra;
    const b = i.onBoard;
    check(b === null || b >= i.taxi, 'Fuel on board doesn’t cover taxi.', 'onBoard');
    const end = b === null ? null : ((b - i.taxi) / i.burn) * 60;
    return {
      required,
      trip,
      tripTime: duration(mins),
      reserveFuel,
      alternateFuel: alt || null,
      contingencyFuel: cont || null,
      surplus: b === null ? null : b - required,
      atLanding: b === null ? null : b - i.taxi - trip,
      endurance: end === null ? null : duration(end),
      enduranceMinutes: end,
    };
  },
  examples: [
    {
      title: 'Day VFR cross-country',
      inputs: { burn: 9, minutes: 150, reserve: 45, taxi: 1.5, onBoard: 40 },
      outputs: {
        trip: 22.5,
        reserveFuel: 6.75,
        required: 30.75,
        surplus: 9.25,
        atLanding: 16,
        enduranceMinutes: 256.666667,
        tripTime: '2 h 30 min',
      },
    },
    {
      title: 'IFR with an alternate, in liters',
      inputs: {
        units: 'liters',
        burn: 40,
        by: 'distance',
        distance: 300,
        groundSpeed: 150,
        alternate: 30,
        taxi: 5,
        contingency: 10,
      },
      outputs: { trip: 80, contingencyFuel: 8, alternateFuel: 20, reserveFuel: 30, required: 143 },
    },
    {
      title: 'Turboprop in pounds',
      inputs: { units: 'lb', burn: 600, minutes: 90, taxi: 100, extra: 200, onBoard: 1500 },
      outputs: { required: 1650, surplus: -150, endurance: '2 h 20 min' },
    },
    {
      title: 'Short hop in kilograms',
      inputs: { units: 'kg', burn: 20, minutes: 45, reserve: 30 },
      outputs: { required: 25, endurance: null },
    },
  ],
  refusals: [{ inputs: { burn: 10 }, message: 'time en route' }],
});

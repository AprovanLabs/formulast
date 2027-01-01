import { defineFormula, f } from 'formulast';
import { duration, need, unitsIn } from '../_shared/sea';

const u = (unit: string) => ({ units: { us: { unit } } });
const vol = { unit: 'L', follows: u('gal') };
const flow = { unit: 'L/h', follows: u('gal/h') };

export default defineFormula({
  title: 'Boat fuel range',
  summary: 'Finds fuel burn, range, and the safe turnaround distance under the rule of thirds.',
  about:
    'The rule of thirds spends one third of the fuel going out, one third coming back, and keeps one third in reserve for weather, current, and detours. Measure burn on your own boat when you can. Without a measurement, Dave Gerr’s in-service figures are 0.1 US gallon per horsepower-hour for gasoline and 0.054 for diesel, applied to the power actually used. That is well below rated power, since power drops much faster than rpm. Head seas, a foul bottom, and a heavy load all cut the range.',
  tags: [
    'rule of thirds',
    'boat fuel consumption',
    'gallons per hour',
    'fuel burn',
    'nautical miles per gallon',
    'how far can my boat go',
    'boating range',
  ],
  equation:
    'range = fuel ÷ burn × speed\nsafe one-way distance = range × (1 − reserve) ÷ 2\nestimated burn = hp × 0.1 gal/h (gasoline) or 0.054 gal/h (diesel)',
  sources: [
    {
      title: 'US Coast Guard, A Boater’s Guide to the Federal Requirements for Recreational Boats',
      url: 'https://uscgboating.org/assets/1/AssetManager/Boaters-Guide-to-Federal-Requirements-for-Receational-Boats-20231108.pdf',
    },
    {
      title: 'Dave Gerr, Understanding Engine Performance and Engine Performance Curves',
      url: 'https://www.gerrmarine.com/Articles/enginepowercurves.pdf',
    },
  ],
  caution:
    'An estimate only. Carry extra fuel for weather and current, and know how much of your tank is truly usable.',
  inputs: {
    units: unitsIn('metric', ['Liters', 'US gallons']),
    fuel: f.number({ label: 'Usable fuel', ...vol, min: 1, max: 1e6 }),
    speed: f.number({ label: 'Cruising speed', unit: 'kt', min: 1, max: 100 }),
    by: f.choice({
      label: 'Fuel burn',
      default: 'known',
      options: {
        known: 'I know it',
        gasoline: 'Estimate for gasoline',
        diesel: 'Estimate for diesel',
      },
    }),
    burn: f.optional(
      f.number({
        label: 'Burn at cruising speed',
        ...flow,
        min: 0.1,
        max: 50000,
        when: { by: 'known' },
        help: 'Total for all engines.',
      }),
    ),
    power: f.optional(
      f.number({
        label: 'Power used at cruise',
        unit: 'hp',
        min: 1,
        max: 50000,
        when: { by: ['gasoline', 'diesel'] },
        help: 'Total for all engines, from the propeller power curve. Often around half to two thirds of rated power.',
      }),
    ),
    reserve: f.percent({
      label: 'Reserve',
      min: 0,
      max: 80,
      default: 33.33,
      advanced: true,
      help: '33.33 is the rule of thirds.',
    }),
    trip: f.optional(
      f.number({
        label: 'Planned trip distance',
        unit: 'nmi',
        min: 0.1,
        max: 20000,
        help: 'Distance to your destination.',
      }),
    ),
    route: f.choice({
      label: 'Trip type',
      default: 'round',
      options: { round: 'Out and back', oneWay: 'One way, or total distance' },
    }),
  },
  outputs: {
    safe: f.number({
      label: 'Safe one-way distance',
      unit: 'nmi',
      decimals: 1,
      help: 'Turn back by here.',
    }),
    range: f.number({ label: 'Range to empty', unit: 'nmi', decimals: 1 }),
    usable: f.number({ label: 'Range keeping the reserve', unit: 'nmi', decimals: 1 }),
    rate: f.number({ label: 'Fuel burn', ...flow, decimals: 1 }),
    economy: f.number({ label: 'Fuel per nautical mile', ...vol, decimals: 2 }),
    endurance: f.text({ label: 'Running time to empty' }),
    kept: f.number({ label: 'Fuel held in reserve', ...vol, decimals: 1 }),
    tripFuel: f.optional(f.number({ label: 'Fuel for the trip', ...vol, decimals: 1 })),
    tripTime: f.optional(f.text({ label: 'Time for the trip' })),
    verdict: f.optional(f.text({ label: 'Trip check' })),
  },
  compute: (i) => {
    let rate: number;
    if (i.by === 'known') rate = need(i.burn, 'burn', 'the fuel burn');
    else {
      const gal = need(i.power, 'power', 'the power used') * (i.by === 'gasoline' ? 0.1 : 0.054);
      rate = i.units === 'us' ? gal : gal * 3.785411784;
    }
    // 33.33 stands for exactly one third.
    const keep = i.reserve === 33.33 ? 1 / 3 : i.reserve / 100;
    const hours = i.fuel / rate;
    const range = hours * i.speed;
    const usable = range * (1 - keep);
    const economy = rate / i.speed;
    const trip = i.trip === null ? null : i.trip * (i.route === 'round' ? 2 : 1);
    const tripFuel = trip === null ? null : trip * economy;
    return {
      safe: usable / 2,
      range,
      usable,
      rate,
      economy,
      endurance: duration(hours * 60),
      kept: i.fuel * keep,
      tripFuel,
      tripTime: trip === null ? null : duration((trip / i.speed) * 60),
      verdict:
        trip === null
          ? null
          : trip <= usable
            ? 'Within range with the reserve intact'
            : trip <= range
              ? 'Uses part of the reserve'
              : 'Beyond the fuel on board',
    };
  },
  examples: [
    {
      title: 'Coastal cruiser',
      inputs: { fuel: 300, speed: 20, burn: 60, trip: 25 },
      outputs: {
        range: 100,
        safe: 33.33333333,
        economy: 3,
        kept: 100,
        tripFuel: 150,
        tripTime: '2 h 30 min',
        verdict: 'Within range with the reserve intact',
        endurance: '5 h 00 min',
      },
    },
    {
      title: 'Gasoline estimate in gallons',
      inputs: { units: 'us', fuel: 90, speed: 24, by: 'gasoline', power: 150 },
      outputs: { rate: 15, range: 144, safe: 48 },
    },
    {
      title: 'Diesel trawler with a 20% reserve',
      inputs: {
        fuel: 1000,
        speed: 8,
        by: 'diesel',
        power: 100,
        reserve: 20,
        trip: 350,
        route: 'oneWay',
      },
      outputs: {
        rate: 20.4412236336,
        range: 391.3660035,
        usable: 313.0928028,
        verdict: 'Uses part of the reserve',
      },
    },
    {
      title: 'Round trip past the turnaround point',
      inputs: { fuel: 300, speed: 20, burn: 60, trip: 50 },
      outputs: { tripFuel: 300, verdict: 'Uses part of the reserve' },
    },
  ],
});

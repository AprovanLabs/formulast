import { check, defineFormula, f } from 'formulast';
import { amount, money, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Table turnover',
  summary:
    'Measures table turns, seat occupancy, and revenue per available seat hour for a restaurant service.',
  about:
    'Table turnover counts how many parties each table served. Revenue per available seat hour, or RevPASH, divides revenue by seats times hours open, which captures both how full the room was and how much guests spent. Seat occupancy here is the share of available seat time actually used, so it needs the average length of a meal. Comparing services or hours of the day with the same measures shows where pricing, pacing, or the table mix could improve.',
  tags: [
    'revpash',
    'table turns',
    'revenue per available seat hour',
    'seat occupancy',
    'average check',
    'revenue management',
    'restaurant',
  ],
  equation:
    'turns = parties ÷ tables\nRevPASH = revenue ÷ (seats × hours open)\naverage check = revenue ÷ covers\nseat occupancy = covers × meal length ÷ (seats × hours open)',
  sources: [
    {
      title:
        'Sheryl E. Kimes, Implementing Restaurant Revenue Management, Cornell Hotel and Restaurant Administration Quarterly 40(3), 1999',
      url: 'https://doi.org/10.1177/001088049904000315',
    },
  ],
  inputs: {
    tables: f.integer({ label: 'Tables', min: 1, max: 10000 }),
    seats: f.integer({ label: 'Seats', min: 1, max: 100000 }),
    hours: f.number({ label: 'Length of service', unit: 'h', min: 0.25, max: 744, step: 0.25 }),
    parties: f.integer({ label: 'Parties served', min: 1, max: 1e7 }),
    covers: f.integer({ label: 'Guests served', min: 1, max: 1e8 }),
    revenue: amount('Revenue', { max: 1e11 }),
    meal: f.optional(f.number({ label: 'Average meal length', unit: 'min', min: 1, max: 600 })),
  },
  outputs: {
    turns: num('Table turns', 2),
    revpash: money('RevPASH'),
    check: money('Average check per guest'),
    perParty: money('Average check per party'),
    size: num('Average party size', 1),
    perSeat: num('Guests per seat', 2),
    perTable: money('Revenue per table'),
    occupancy: f.optional(pct('Seat occupancy')),
    tableUse: f.optional(pct('Table occupancy')),
    maxTurns: f.optional(num('Most turns possible', 2)),
  },
  compute: ({ tables, seats, hours, parties, covers, revenue, meal }) => {
    check(seats >= tables, 'There must be at least as many seats as tables.', 'seats');
    check(covers >= parties, 'There must be at least as many guests as parties.', 'covers');
    const m = meal === null ? null : meal / 60;
    return {
      turns: parties / tables,
      revpash: revenue / (seats * hours),
      check: revenue / covers,
      perParty: revenue / parties,
      size: covers / parties,
      perSeat: covers / seats,
      perTable: revenue / tables,
      occupancy: m === null ? null : ((covers * m) / (seats * hours)) * 100,
      tableUse: m === null ? null : ((parties * m) / (tables * hours)) * 100,
      maxTurns: m === null ? null : hours / m,
    };
  },
  examples: [
    {
      title: 'Dinner service in a 100-seat room',
      inputs: {
        tables: 30,
        seats: 100,
        hours: 4,
        parties: 75,
        covers: 200,
        revenue: 5000,
        meal: 72,
      },
      outputs: {
        turns: 2.5,
        revpash: 12.5,
        check: 25,
        occupancy: 60,
        tableUse: 75,
        maxTurns: 3.333333,
      },
    },
    {
      title: 'Lunch without meal length',
      inputs: { tables: 12, seats: 40, hours: 3, parties: 30, covers: 60, revenue: 1080 },
      outputs: { turns: 2.5, revpash: 9, check: 18, perTable: 90, occupancy: null },
    },
  ],
  refusals: [
    {
      inputs: { tables: 10, seats: 40, hours: 3, parties: 20, covers: 10, revenue: 100 },
      message: 'guests as parties',
    },
  ],
});

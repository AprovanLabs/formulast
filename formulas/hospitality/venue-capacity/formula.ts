import { check, defineFormula, f, plural } from 'formulast';
import { down, up } from '../_shared/common';

const SQM = 0.09290304;
const STYLES = {
  banquet: { label: 'Banquet rounds', per: 15, seats: 8 },
  reception: { label: 'Full reception with dance floor', per: 20, seats: 8 },
  theater: { label: 'Theater rows', per: 10, seats: 0 },
  classroom: { label: 'Classroom', per: 20, seats: 3 },
  cocktail: { label: 'Cocktail with bistro tables', per: 8, seats: 6 },
  standing: { label: 'Standing only', per: 7, seats: 0 },
  uShape: { label: 'U-shape', per: 35, seats: 3 },
};
type Style = keyof typeof STYLES;

const side = (label: string) =>
  f.number({
    label,
    unit: 'ft',
    min: 1,
    max: 5000,
    follows: { units: { metric: { unit: 'm', max: 1500 } } },
  });
const area = { units: { metric: { unit: 'm²' } } };
const sq = (label: string) => f.number({ label, unit: 'sq ft', decimals: 0, follows: area });

export default defineFormula({
  title: 'Venue capacity',
  summary: 'Estimates how many guests and tables fit in a room or tent for a given seating style.',
  about:
    'Usable floor area is divided by a planning allowance per guest: 7 sq ft standing, 8 with bistro tables, 10 in theater rows, 15 at banquet rounds, 20 for classroom seating or a reception that includes a bar and dance floor, and 35 in a U-shape. Space for a bar or dance floor comes off every layout except the reception, whose allowance already includes both; space for a stage or buffet comes off all of them. Tables default to 8 seats at a round, 3 at a classroom table, and one bistro table per 6 guests. Where everyone sits at a table, fit and the area needed go by the seats at whole tables. Odd shapes, columns, and exits reduce what really fits, so confirm with a floor plan.',
  tags: [
    'room capacity',
    'tent size',
    'square feet per person',
    'how many tables do i need',
    'seating capacity',
    'event planning',
    'wedding',
  ],
  equation:
    'guests = floor((area − reserved area) ÷ area per guest)\ntables = floor(guests ÷ seats per table)\narea needed = places × area per guest + reserved area\nplaces = tables needed × seats per table, or guests where no seats are counted',
  sources: [
    {
      title: 'University of Kentucky Events, Tent Capacity Chart',
      url: 'https://events.uky.edu/sites/default/files/2022-04/TENT%20CAPACITY%20CHART%20v2.pdf',
    },
    {
      title: 'Arizona State University, Event Planning Guide: Room Size Estimates',
      url: 'https://eventguide.engineering.asu.edu/planning-process/location/',
    },
  ],
  caution:
    'A planning estimate only. The posted occupancy limit and local fire code always govern, and accessible routes need clear space.',
  inputs: {
    units: f.choice({ label: 'Units', options: { us: 'Feet', metric: 'Meters' }, default: 'us' }),
    length: side('Length'),
    width: side('Width'),
    style: f.choice({
      label: 'Seating style',
      options: Object.fromEntries(Object.entries(STYLES).map(([k, s]) => [k, s.label])) as Record<
        Style,
        string
      >,
      default: 'banquet',
    }),
    danceFloor: f.number({
      label: 'Area for bar and dance floor',
      help: 'Left in for the full reception layout, which already allows for both.',
      unit: 'sq ft',
      min: 0,
      max: 1e7,
      default: 0,
      follows: area,
    }),
    reserved: f.number({
      label: 'Area for stage, buffet, or other',
      unit: 'sq ft',
      min: 0,
      max: 1e7,
      default: 0,
      follows: area,
    }),
    seats: f.optional(
      f.integer({
        label: 'Guests per table',
        help: 'Leave blank for the usual number.',
        min: 1,
        max: 100,
      }),
    ),
    guests: f.optional(f.integer({ label: 'Expected guests', min: 1, max: 1e6 })),
  },
  outputs: {
    capacity: f.integer({ label: 'Guest capacity' }),
    tables: f.optional(f.integer({ label: 'Tables that fit' })),
    seated: f.optional(f.integer({ label: 'Seats at full tables' })),
    total: sq('Floor area'),
    usable: sq('Usable area'),
    perGuest: f.number({ label: 'Area per guest', unit: 'sq ft', decimals: 1, follows: area }),
    needed: f.optional(sq('Area needed for expected guests')),
    tablesNeeded: f.optional(f.integer({ label: 'Tables for expected guests' })),
    fit: f.optional(f.text({ label: 'Fit' })),
    compare: f.table({
      label: 'Other layouts',
      columns: { style: f.text({ label: 'Style' }), guests: f.integer({ label: 'Guests' }) },
    }),
  },
  compute: ({ units, length, width, style, danceFloor, reserved, seats, guests }) => {
    const k = units === 'metric' ? SQM : 1;
    const total = (length * width) / k;
    const floor = danceFloor / k;
    const other = reserved / k;
    check(
      floor + other < total,
      'The reserved area must be smaller than the floor area.',
      floor > other ? 'danceFloor' : 'reserved',
    );
    const heldFor = (o: Style) => (o === 'reception' ? other : floor + other);
    const held = heldFor(style);
    const usable = total - held;
    const s = STYLES[style];
    const capacity = down(usable / s.per);
    const per = s.seats ? (seats ?? s.seats) : 0;
    const tables = per ? Math.floor(capacity / per) : null;
    const seated = tables !== null && style !== 'cocktail' ? tables * per : null;
    const tablesNeeded = guests !== null && per ? up(guests / per) : null;
    let fit: string | null = null;
    let needed: number | null = null;
    if (guests !== null) {
      const room = seated ?? capacity;
      const places = seated !== null ? tablesNeeded! * per : guests;
      needed = (places * s.per + held) * k;
      if (guests <= room)
        fit =
          guests === room
            ? 'Fits exactly'
            : `Fits with room for ${room - guests} more${seated !== null ? ' at the tables' : ''}`;
      else if (seated !== null && guests <= capacity)
        fit = `Needs ${plural(tablesNeeded! - tables!, 'more table', 'more tables')} than fit`;
      else fit = `Too small by ${plural(guests - room, seated !== null ? 'seat' : 'guest')}`;
    }
    return {
      capacity,
      tables,
      seated,
      total: total * k,
      usable: usable * k,
      perGuest: s.per * k,
      needed,
      tablesNeeded,
      fit,
      compare: (Object.keys(STYLES) as Style[]).map((o) => ({
        style: STYLES[o].label,
        guests: down((total - heldFor(o)) / STYLES[o].per),
      })),
    };
  },
  examples: [
    {
      title: '40 × 60 ft tent with a dance floor',
      inputs: { length: 60, width: 40, danceFloor: 400, guests: 120 },
      outputs: {
        capacity: 133,
        tables: 16,
        seated: 128,
        usable: 2000,
        needed: 2200,
        tablesNeeded: 15,
        fit: 'Fits with room for 8 more at the tables',
        // The reception allowance already includes the dance floor: 2400 ÷ 20.
        compare: [
          { guests: 133 },
          { guests: 120 },
          { guests: 200 },
          { guests: 100 },
          { guests: 250 },
          { guests: 285 },
          { guests: 57 },
        ],
      },
    },
    {
      title: 'Room for the guests but not their tables',
      inputs: { length: 60, width: 40, danceFloor: 400, guests: 130 },
      // 17 tables × 8 seats × 15 sq ft + 400.
      outputs: {
        tablesNeeded: 17,
        needed: 2440,
        fit: 'Needs 1 more table than fit',
      },
    },
    {
      title: 'Reception with a stage',
      inputs: { length: 60, width: 40, style: 'reception', danceFloor: 400, reserved: 200 },
      outputs: { capacity: 110, usable: 2200 },
    },
    {
      title: '30 × 60 ft tent, standing',
      inputs: { length: 60, width: 30, style: 'standing' },
      outputs: {
        capacity: 257,
        tables: null,
        compare: [
          { guests: 120 },
          { guests: 90 },
          { guests: 180 },
          { guests: 90 },
          { guests: 225 },
          { guests: 257 },
          { guests: 51 },
        ],
      },
    },
    {
      title: 'Classroom in a metric hall',
      inputs: { units: 'metric', length: 20, width: 10, style: 'classroom', guests: 120 },
      outputs: {
        capacity: 107,
        tables: 35,
        needed: 222.967296,
        tablesNeeded: 40,
        fit: 'Too small by 15 seats',
      },
    },
  ],
  refusals: [{ inputs: { length: 10, width: 10, reserved: 100 }, message: 'smaller than' }],
});

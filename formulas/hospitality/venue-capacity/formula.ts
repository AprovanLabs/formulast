import { check, defineFormula, f } from 'formulast';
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
    'Usable floor area is divided by a planning allowance per guest: 7 sq ft standing, 8 with bistro tables, 10 in theater rows, 15 at banquet rounds, 20 for classroom seating or a reception that includes a bar and dance floor, and 35 in a U-shape. Subtract space taken by a stage, buffet, or dance floor when the style doesn’t already include it. Tables default to 8 seats at a round, 3 at a classroom table, and one bistro table per 6 guests. Odd shapes, columns, and exits reduce what really fits, so confirm with a floor plan.',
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
    'guests = floor((area − reserved area) ÷ area per guest)\ntables = floor(guests ÷ seats per table)\narea needed = guests × area per guest + reserved area',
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
    reserved: f.number({
      label: 'Area for stage, bar, or dance floor',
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
  compute: ({ units, length, width, style, reserved, seats, guests }) => {
    const k = units === 'metric' ? SQM : 1;
    const total = (length * width) / k;
    const held = reserved / k;
    check(held < total, 'The reserved area must be smaller than the floor area.', 'reserved');
    const usable = total - held;
    const s = STYLES[style];
    const capacity = down(usable / s.per);
    const per = s.seats ? (seats ?? s.seats) : 0;
    const tables = per ? Math.floor(capacity / per) : null;
    const standingTables = style === 'cocktail';
    return {
      capacity,
      tables,
      seated: tables !== null && !standingTables ? tables * per : null,
      total: total * k,
      usable: usable * k,
      perGuest: s.per * k,
      needed: guests === null ? null : (guests * s.per + held) * k,
      tablesNeeded: guests !== null && per ? up(guests / per) : null,
      fit:
        guests === null
          ? null
          : guests <= capacity
            ? `Fits with room for ${capacity - guests} more`
            : `Too small by ${guests - capacity} guests`,
      compare: Object.values(STYLES).map((o) => ({ style: o.label, guests: down(usable / o.per) })),
    };
  },
  examples: [
    {
      title: '40 × 60 ft tent with a dance floor',
      inputs: { length: 60, width: 40, reserved: 400, guests: 120 },
      outputs: {
        capacity: 133,
        tables: 16,
        seated: 128,
        usable: 2000,
        needed: 2200,
        tablesNeeded: 15,
        fit: 'Fits with room for 13 more',
      },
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
        fit: 'Too small by 13 guests',
      },
    },
  ],
  refusals: [{ inputs: { length: 10, width: 10, reserved: 100 }, message: 'smaller than' }],
});

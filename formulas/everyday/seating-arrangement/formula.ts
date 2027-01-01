import { check, defineFormula, f, plural } from 'formulast';
import { keyOf, maybeName, nameField, roster, tidy } from '../_shared/w2-groups-roster';
import { floorOf, type Room, seat } from './seat';

const MAX_ROWS = 150;
const MAX_GUESTS = 400;
const MAX_TABLES = 40;
const LIMIT = 140000;

const expand = (tables: { table: string; seats: number; count: number }[]) =>
  tables.flatMap((t) =>
    Array.from({ length: t.count }, (_, i) => ({
      name: t.count > 1 ? `${tidy(t.table)} ${i + 1}` : tidy(t.table),
      seats: t.seats,
    })),
  );

const guest = (name: string, group = '', party = 1) => ({ name, group, party });

export default defineFormula({
  title: 'Seating arrangement',
  summary: 'Seats guests at tables, keeping groups together and chosen guests apart.',
  about:
    'Plans table seating for weddings, dinners, and conferences. Each row is one guest or a party that sits together, and rows sharing a group name share a table. A keep-apart rule can name guests or whole groups. Choose between using as few tables as possible and spreading guests evenly, which fills every table to about the same share of its seats. Groups and rules are never broken. The search proves the plan optimal when it can rule out every better one within a fixed amount of work; otherwise it returns the best plan found and says so. It assigns tables only, not seats within a table.',
  tags: [
    'seating chart',
    'seating plan',
    'wedding seating',
    'table plan',
    'who sits where',
    'how to seat guests at tables',
    'assign guests to tables',
    'dinner party seating',
  ],
  equation:
    'fewest tables: minimize the number of tables with guests\neven spread: minimize Σ (guests at table)² ÷ seats at table',
  sources: [
    {
      title: 'R. Lewis and F. Carroll, Creating seating plans: a practical application, JORS 2016',
      url: 'https://doi.org/10.1057/jors.2016.34',
    },
    {
      title:
        'S. Martello and P. Toth, Knapsack Problems: Algorithms and Computer Implementations (1990), ch. 8 Bin-packing',
    },
  ],
  inputs: {
    guests: f.table({
      label: 'Guests',
      min: 1,
      max: MAX_ROWS,
      help: 'Rows with the same group sit together. Raise Seats when one row stands for a couple or family.',
      columns: {
        name: nameField('Guest or party'),
        group: maybeName('Group'),
        party: f.integer({ label: 'Seats', min: 1, max: 50, default: 1 }),
      },
    }),
    tables: f.table({
      label: 'Tables',
      min: 1,
      max: MAX_TABLES,
      help: `Set How many above 1 for several identical tables. Up to ${MAX_TABLES} tables in all.`,
      columns: {
        table: nameField('Table'),
        seats: f.integer({ label: 'Seats each', min: 1, max: 100, default: 8 }),
        count: f.integer({ label: 'How many', min: 1, max: MAX_TABLES, default: 1 }),
      },
    }),
    apart: f.table({
      label: 'Keep apart',
      max: 100,
      default: [],
      help: 'Name a guest or a group on each side.',
      columns: { first: nameField('Guest or group'), second: nameField('Apart from') },
    }),
    goal: f.choice({
      label: 'Goal',
      default: 'fewest',
      options: { fewest: 'Use the fewest tables', even: 'Spread guests evenly' },
    }),
  },
  outputs: {
    used: f.integer({ label: 'Tables used' }),
    seated: f.integer({ label: 'Guests seated' }),
    empty: f.integer({ label: 'Empty seats at used tables' }),
    optimal: f.boolean({ label: 'Proven optimal' }),
    verdict: f.text({ label: 'Plan quality' }),
    plan: f.table({
      label: 'Seating plan',
      columns: {
        table: f.text({ label: 'Table' }),
        guests: f.text({ label: 'Guests', maxLength: 8000 }),
        filled: f.text({ label: 'Seats filled' }),
      },
    }),
    assignments: f.table({
      label: 'Where each guest sits',
      columns: {
        guest: f.text({ label: 'Guest' }),
        table: f.text({ label: 'Table' }),
        group: f.text({ label: 'Group' }),
        seats: f.integer({ label: 'Seats' }),
      },
    }),
    occupancy: f.hidden(
      f.table({
        label: 'Occupancy of every table',
        columns: {
          table: f.text({ label: 'Table' }),
          guests: f.integer({ label: 'Guests' }),
          capacity: f.integer({ label: 'Capacity' }),
        },
      }),
    ),
    lowerBound: f.hidden(
      f.optional(f.integer({ label: 'Fewest tables the seat count alone allows' })),
    ),
  },
  compute: ({ guests, tables, apart, goal }) => {
    const { names, index } = roster(
      guests.map((g) => g.name),
      'guests',
      'guest',
    );
    roster(
      tables.map((t) => t.table),
      'tables',
      'table',
    );
    const tableCount = tables.reduce((s, t) => s + t.count, 0);
    check(
      tableCount <= MAX_TABLES,
      `That makes ${tableCount} tables. Use at most ${MAX_TABLES}.`,
      'tables',
    );
    const room = expand(tables);
    roster(
      room.map((t) => t.name),
      'tables',
      'table',
    );
    const total = guests.reduce((s, g) => s + g.party, 0);
    check(total <= MAX_GUESTS, `That makes ${total} guests. Seat at most ${MAX_GUESTS}.`, 'guests');
    const seats = room.reduce((s, t) => s + t.seats, 0);
    check(
      total <= seats,
      `${plural(total, 'guest')} need seats but the tables hold ${seats}. Add ${plural(total - seats, 'seat')}.`,
      'tables',
    );

    const groupBlock = new Map<string, number>();
    const blocks: { label: string; rows: number[]; size: number }[] = [];
    const block = guests.map((g, i) => {
      const key = keyOf(g.group);
      let b = key ? groupBlock.get(key) : undefined;
      if (b === undefined) {
        b = blocks.length;
        blocks.push({ label: key ? tidy(g.group) : names[i], rows: [], size: 0 });
        if (key) groupBlock.set(key, b);
      }
      blocks[b].rows.push(i);
      blocks[b].size += g.party;
      return b;
    });
    const largest = Math.max(...room.map((t) => t.seats));
    for (const b of blocks)
      check(
        b.size <= largest,
        `${b.label} needs ${b.size} seats together, but the largest table holds ${largest}. Split the group or add a bigger table.`,
        'guests',
      );

    const find = (s: string, row: number) => {
      const key = keyOf(s);
      const g = index.get(key);
      const b = groupBlock.get(key);
      check(
        g !== undefined || b !== undefined,
        `Row ${row}: no guest or group is named “${tidy(s)}”.`,
        'apart',
      );
      check(
        g === undefined || b === undefined || block[g] === b,
        `Row ${row}: “${tidy(s)}” names both a guest and another group. Rename one of them.`,
        'apart',
      );
      return g !== undefined ? block[g] : b!;
    };
    const avoid = blocks.map(() => new Set<number>());
    apart.forEach((r, i) => {
      const a = find(r.first, i + 1);
      const b = find(r.second, i + 1);
      check(
        a !== b,
        `Row ${i + 1}: ${tidy(r.first)} and ${tidy(r.second)} are in the same group, so they can’t sit apart.`,
        'apart',
      );
      avoid[a].add(b);
      avoid[b].add(a);
    });
    check(
      room.length > 1 || !apart.length,
      `${tidy(apart[0]?.first)} and ${tidy(apart[0]?.second)} must sit apart, but there is only one table.`,
      'apart',
    );

    const r: Room = {
      size: blocks.map((b) => b.size),
      avoid: avoid.map((s) => [...s]),
      cap: room.map((t) => t.seats),
      goal,
    };
    const { at, done } = seat(r, LIMIT);
    check(
      at,
      done
        ? 'No seating fits every group at these tables while keeping those guests apart. Add a table, split a group, or drop a rule.'
        : 'No seating turned up within the search limit. Try adding a table, splitting a large group, or dropping a rule.',
    );

    // Among identical tables, fill the earliest listed first.
    const where = at.slice();
    const byCap = new Map<number, number[]>();
    room.forEach((t, i) => {
      byCap.set(t.seats, [...(byCap.get(t.seats) ?? []), i]);
    });
    const firstRow = room.map(() => Infinity);
    block.forEach((b, i) => {
      firstRow[at[b]] = Math.min(firstRow[at[b]], i);
    });
    const move = room.map((_, i) => i);
    for (const same of byCap.values()) {
      const order = same.slice().sort((x, y) => firstRow[x] - firstRow[y] || x - y);
      order.forEach((t, j) => {
        move[t] = same[j];
      });
    }
    for (let b = 0; b < where.length; b++) where[b] = move[at[b]];

    const rowsAt: number[][] = room.map(() => []);
    block.forEach((b, i) => {
      rowsAt[where[b]].push(i);
    });
    // Keep each group's rows next to each other.
    for (const rows of rowsAt)
      rows.sort((x, y) => blocks[block[x]].rows[0] - blocks[block[y]].rows[0] || x - y);
    const load = rowsAt.map((rows) => rows.reduce((s, i) => s + guests[i].party, 0));
    const used = load.filter((l) => l > 0).length;
    const floor = floorOf(r);
    const show = (i: number) =>
      guests[i].party > 1 ? `${names[i]} (${guests[i].party})` : names[i];

    let verdict: string;
    if (goal === 'fewest')
      verdict = done
        ? `No valid seating uses fewer than ${plural(used, 'table')}.`
        : `Best found within the search limit. A seating with fewer tables may exist; the seat count alone needs at least ${floor}.`;
    else
      verdict = done
        ? 'No valid seating spreads guests more evenly.'
        : 'Best found within the search limit. A more even seating may exist.';

    return {
      used,
      seated: total,
      empty: room.reduce((s, t, i) => s + (load[i] ? t.seats - load[i] : 0), 0),
      optimal: done,
      verdict,
      plan: room
        .map((t, i) => ({
          table: t.name,
          guests: rowsAt[i].map(show).join(', '),
          filled: `${load[i]} of ${t.seats}`,
        }))
        .filter((_, i) => load[i] > 0),
      assignments: names
        .map((name, i) => ({
          guest: name,
          table: room[where[block[i]]].name,
          group: tidy(guests[i].group),
          seats: guests[i].party,
        }))
        .sort((x, y) => (keyOf(x.guest) < keyOf(y.guest) ? -1 : 1)),
      occupancy: room.map((t, i) => ({ table: t.name, guests: load[i], capacity: t.seats })),
      lowerBound: goal === 'fewest' ? floor : null,
    };
  },
  checks: {
    'Every guest has one seat and no table overflows': (o, i) => {
      const cap = new Map(expand(i.tables).map((t) => [t.name, t.seats]));
      const load = new Map<string, number>();
      const party = new Map(i.guests.map((g) => [tidy(g.name), g.party]));
      for (const a of o.assignments) {
        if (party.get(a.guest) !== a.seats) return `${a.guest} is wrong`;
        party.delete(a.guest);
        load.set(a.table, (load.get(a.table) ?? 0) + a.seats);
      }
      return (
        party.size === 0 &&
        load.size === o.used &&
        [...load].every(([t, l]) => l <= (cap.get(t) ?? 0))
      );
    },
    'Groups sit together': (o) => {
      const seen = new Map<string, string>();
      return o.assignments.every((a) => {
        const g = keyOf(a.group);
        if (!g) return true;
        if (!seen.has(g)) seen.set(g, a.table);
        return seen.get(g) === a.table;
      });
    },
    'Keep-apart rules hold': (o, i) => {
      const at = new Map<string, string>();
      for (const a of o.assignments) {
        at.set(keyOf(a.guest), a.table);
        if (a.group) at.set(keyOf(a.group), a.table);
      }
      return i.apart.every((r) => at.get(keyOf(r.first)) !== at.get(keyOf(r.second)));
    },
  },
  probes: [
    ...(['fewest', 'even'] as const).map((goal) => ({
      // Every seat is needed.
      guests: Array.from({ length: 120 }, (_, i) =>
        guest(`G${i}`, '', [2 + (Math.floor(i / 4) % 3), 4, 3, 3 - (Math.floor(i / 4) % 3)][i % 4]),
      ),
      tables: [{ table: 'T', seats: 12, count: 30 }],
      apart: [],
      goal,
    })),
    ...(['fewest', 'even'] as const).map((goal) => ({
      guests: Array.from({ length: 100 }, (_, i) =>
        guest(`G${i}`, '', 2 + (((i * 2654435761) >>> 7) % 4)),
      ),
      tables: [{ table: 'T', seats: 11, count: 40 }],
      apart: Array.from({ length: 90 }, (_, i) => ({
        first: `G${i}`,
        second: `G${(i * 7 + 3) % 100}`,
      })),
      goal,
    })),
    {
      guests: Array.from({ length: 50 }, (_, i) =>
        guest(`G${i}`, '', 4 + ((i * 31 + (i >> 2)) % 6)),
      ),
      tables: [{ table: 'T', seats: 17, count: 30 }],
      apart: [],
    },
    {
      guests: Array.from({ length: 150 }, (_, i) => guest(`G${i}`, '', 1 + ((i * 5) % 3))),
      tables: [
        { table: 'A', seats: 9, count: 20 },
        { table: 'B', seats: 7, count: 20 },
      ],
      apart: Array.from({ length: 100 }, (_, i) => ({
        first: `G${i}`,
        second: `G${(i * 13 + 7) % 150 === i ? i + 1 : (i * 13 + 7) % 150}`,
      })),
    },
    {
      guests: Array.from({ length: 150 }, (_, i) => guest(`G${i}`, '', 1 + ((i * 5) % 3))),
      tables: [
        { table: 'A', seats: 9, count: 20 },
        { table: 'B', seats: 7, count: 20 },
      ],
      apart: Array.from({ length: 100 }, (_, i) => ({ first: `G${i}`, second: `G${i + 50}` })),
      goal: 'even',
    },
    {
      guests: Array.from({ length: 60 }, (_, i) => guest(`G${i}`, '', 3 + ((i * 7) % 5))),
      tables: [{ table: 'T', seats: 13, count: 30 }],
      apart: [],
    },
  ],
  examples: [
    {
      title: 'Rehearsal dinner for 24',
      inputs: {
        guests: [
          guest('Elena & Sam', 'Couple', 2),
          guest('Maya', 'Couple'),
          guest('Jonah', 'Couple'),
          guest('The Rossis', 'Family', 4),
          guest('Grandma Lucia', 'Family'),
          guest('Uncle Pete'),
          guest('The Okafors', 'Okafor side', 3),
          guest('Aunt Bisi', 'Okafor side'),
          guest('Dev & Anika', 'College', 2),
          guest('Chris', 'College'),
          guest('Hana', 'College'),
          guest('Marco & Lee', 'Work', 2),
          guest('Fatima', 'Work'),
          guest('Owen', 'Work'),
          guest('The Parks', '', 2),
        ],
        tables: [{ table: 'Table', seats: 8, count: 4 }],
        apart: [
          { first: 'Uncle Pete', second: 'The Okafors' },
          { first: 'Chris', second: 'Owen' },
        ],
      },
      outputs: { used: 3, seated: 24, empty: 0, optimal: true },
    },
    {
      title: 'Workshop spread across tables',
      inputs: {
        guests: [
          guest('Design', '', 3),
          guest('Sales', '', 3),
          guest('Support', '', 2),
          guest('Finance', '', 2),
          guest('Legal', '', 1),
          guest('Ops', '', 1),
        ],
        tables: [{ table: 'Pod', seats: 6, count: 3 }],
        goal: 'even',
      },
      outputs: {
        used: 3,
        optimal: true,
        occupancy: [{ guests: 4 }, { guests: 4 }, { guests: 4 }],
      },
    },
    {
      title: 'Mixed table sizes',
      inputs: {
        guests: [
          guest('Nguyens', '', 5),
          guest('Bakers', '', 4),
          guest('Silvas', '', 3),
          guest('Kim'),
        ],
        tables: [
          { table: 'Window', seats: 4 },
          { table: 'Long table', seats: 8 },
          { table: 'Patio', seats: 6 },
        ],
        apart: [{ first: 'Kim', second: 'Bakers' }],
      },
      outputs: { used: 2, optimal: true, lowerBound: 2 },
    },
    {
      title: 'Only one arrangement works',
      inputs: {
        guests: [guest('Ana', 'Chess'), guest('Ben', 'Chess'), guest('Cy'), guest('Dee')],
        tables: [
          { table: 'North', seats: 3 },
          { table: 'South', seats: 1 },
        ],
        apart: [{ first: 'Dee', second: 'Chess' }],
      },
      outputs: {
        used: 2,
        optimal: true,
        plan: [
          { table: 'North', guests: 'Ana, Ben, Cy' },
          { table: 'South', guests: 'Dee' },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { guests: [guest('Family', '', 6)], tables: [{ table: 'T', seats: 4, count: 2 }] },
      message: 'largest table holds 4',
    },
    {
      inputs: { guests: [guest('Family', '', 6)], tables: [{ table: 'T', seats: 4 }] },
      message: 'Add 2 seats',
    },
    {
      inputs: {
        guests: [guest('A', '', 3), guest('B', '', 3), guest('C', '', 3)],
        tables: [{ table: 'T', seats: 5, count: 2 }],
      },
      message: 'No seating fits',
    },
  ],
});

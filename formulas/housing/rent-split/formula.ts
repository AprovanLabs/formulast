import { check, defineFormula, f, sum } from 'formulast';
import { amount, money, pct, rate } from '../_shared/money';

export default defineFormula({
  title: 'Rent split',
  summary: 'Divides rent among roommates by bedroom size, private amenities, and shared space.',
  about:
    'Each roommate first pays an agreed premium for private extras such as an en-suite bathroom, a balcony, or a parking space. Part of what remains pays for shared space like the kitchen and living room and is split equally per person. The rest is split by bedroom size. Set the shared portion to 0% to split purely by size, or 100% to split equally. Amounts are rounded to the cent so they add up exactly to the rent.',
  tags: [
    'rent split',
    'split rent',
    'roommates',
    'housemates',
    'fair share',
    'room size',
    'shared housing',
    'apartment',
    'how should we split rent fairly',
  ],
  equation:
    'base = rent − premiums\nshare = premium + base × (s × people ÷ total people + (1 − s) × size ÷ total size)\ns = portion for shared space',
  inputs: {
    rent: amount('Total monthly rent', { max: 1e7 }),
    rooms: f.table({
      label: 'Rooms',
      min: 2,
      max: 12,
      help: 'Measure every room in the same unit. Count two people for a couple sharing.',
      columns: {
        name: f.text({ label: 'Who', maxLength: 30 }),
        size: f.number({ label: 'Size', min: 1, max: 100000 }),
        premium: f.money({ label: 'Extras', min: 0, max: 1e7 }),
        people: f.integer({ label: 'People', min: 1, max: 10 }),
      },
    }),
    shared: rate('Portion for shared space', { default: 50, step: 5 }),
  },
  outputs: {
    average: money('Average per person'),
    spread: money('Gap between highest and lowest room'),
    shares: f.table({
      label: 'Each room’s share',
      columns: {
        name: f.text({ label: 'Who' }),
        pays: money('Pays'),
        each: money('Per person'),
        portion: pct('Share', 1),
      },
    }),
  },
  compute: ({ rent, rooms, shared }) => {
    const premiums = sum(rooms.map((r) => r.premium));
    check(premiums <= rent, 'The extras add up to more than the rent.', 'rooms');
    const base = rent - premiums;
    const size = sum(rooms.map((r) => r.size));
    const people = sum(rooms.map((r) => r.people));
    const s = shared / 100;
    const exact = rooms.map(
      (r) => (r.premium + base * ((s * r.people) / people + ((1 - s) * r.size) / size)) * 100,
    );
    // Hand out leftover cents to the largest remainders.
    const cents = exact.map((x) => Math.floor(x + 1e-7));
    let left = Math.round(rent * 100) - sum(cents);
    const order = exact
      .map((_, i) => i)
      .sort((a, b) => exact[b] - cents[b] - (exact[a] - cents[a]) || a - b);
    for (let j = 0; left > 0; j = (j + 1) % order.length, left--) cents[order[j]]++;
    const pays = cents.map((c) => c / 100);
    return {
      average: rent / people,
      spread: (Math.max(...cents) - Math.min(...cents)) / 100,
      shares: rooms.map((r, i) => ({
        name: r.name.trim() || `Room ${i + 1}`,
        pays: pays[i],
        each: pays[i] / r.people,
        portion: (pays[i] / rent) * 100,
      })),
    };
  },
  examples: [
    {
      title: 'Three roommates, one en-suite',
      inputs: {
        rent: 3100,
        rooms: [
          { name: 'Alex', size: 180, premium: 100, people: 1 },
          { name: 'Sam', size: 120, premium: 0, people: 1 },
          { name: 'Jordan', size: 100, premium: 0, people: 1 },
        ],
      },
      outputs: { spread: 400, shares: [{ pays: 1275 }, { pays: 950 }, { pays: 875 }] },
    },
    {
      title: 'A couple and a single',
      inputs: {
        rent: 2400,
        shared: 50,
        rooms: [
          { name: 'Couple', size: 150, premium: 0, people: 2 },
          { name: 'Single', size: 150, premium: 0, people: 1 },
        ],
      },
      outputs: { average: 800, shares: [{ pays: 1400, each: 700 }, { pays: 1000 }] },
    },
    {
      title: 'Splitting odd cents',
      inputs: {
        rent: 1000,
        shared: 100,
        rooms: [
          { name: 'A', size: 10, premium: 0, people: 1 },
          { name: 'B', size: 10, premium: 0, people: 1 },
          { name: 'C', size: 10, premium: 0, people: 1 },
        ],
      },
      outputs: { spread: 0.01, shares: [{ pays: 333.34 }, { pays: 333.33 }, { pays: 333.33 }] },
    },
  ],
  refusals: [
    {
      inputs: {
        rent: 100,
        rooms: [
          { name: 'A', size: 10, premium: 200, people: 1 },
          { name: 'B', size: 10, premium: 0, people: 1 },
        ],
      },
      message: 'more than the rent',
    },
  ],
});

import { check, defineFormula, f } from 'formulast';
import { amount, money, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Hotel performance',
  summary:
    'Works out hotel occupancy, average daily rate, or RevPAR from the other two, and the revenue behind them.',
  about:
    'Fill in any two of occupancy, average daily rate, and revenue per available room, and the third follows. Occupancy is the share of available room nights sold. ADR is room revenue per room sold. RevPAR spreads the same revenue over every available room, so it equals ADR times occupancy. Add the number of rooms and nights to see room revenue and nights sold. Use room revenue only, without food, taxes, or other charges. Hotels differ on whether complimentary and out-of-order rooms count, so apply one convention throughout.',
  tags: [
    'revpar',
    'adr',
    'average daily rate',
    'occupancy rate',
    'revenue per available room',
    'hotel',
    'revenue management',
    'how to calculate revpar',
  ],
  equation:
    'occupancy = rooms sold ÷ rooms available\nADR = room revenue ÷ rooms sold\nRevPAR = room revenue ÷ rooms available = ADR × occupancy',
  sources: [{ title: 'STR, Hotel industry glossary: occupancy, ADR, and RevPAR' }],
  solve: { inputs: ['occupancy', 'adr', 'revpar'], count: 2 },
  headline: 'lead',
  inputs: {
    occupancy: f.optional(f.percent({ label: 'Occupancy', min: 0.1, max: 100 })),
    adr: f.optional(amount('Average daily rate (ADR)', { min: 0.01, max: 1e6 })),
    revpar: f.optional(amount('RevPAR', { min: 0.01, max: 1e6 })),
    rooms: f.optional(f.integer({ label: 'Rooms available per night', min: 1, max: 100000 })),
    nights: f.integer({ label: 'Nights in the period', min: 1, max: 3660, default: 30 }),
  },
  outputs: {
    revparOut: money('RevPAR'),
    adrOut: money('Average daily rate'),
    occupancyOut: pct('Occupancy'),
    revenue: f.optional(money('Room revenue')),
    sold: f.optional(num('Room nights sold', 0)),
    available: f.optional(f.integer({ label: 'Room nights available' })),
    unsold: f.optional(num('Room nights unsold', 0)),
    lead: f.text({ label: 'Solved for' }),
  },
  compute: ({ occupancy, adr, revpar, rooms, nights }) => {
    const given = [occupancy, adr, revpar].filter((x) => x !== null).length;
    check(given === 2, 'Fill in exactly two of occupancy, ADR, and RevPAR.');
    let occ = occupancy ?? 0;
    let rate = adr ?? 0;
    let rp = revpar ?? 0;
    let lead: string;
    if (revpar === null) {
      rp = (rate * occ) / 100;
      lead = 'revparOut';
    } else if (adr === null) {
      rate = rp / (occ / 100);
      lead = 'adrOut';
    } else {
      check(rp <= rate, 'RevPAR can’t exceed ADR, since occupancy tops out at 100%.', 'revpar');
      occ = (rp / rate) * 100;
      lead = 'occupancyOut';
    }
    const available = rooms === null ? null : rooms * nights;
    const sold = available === null ? null : (available * occ) / 100;
    return {
      revparOut: rp,
      adrOut: rate,
      occupancyOut: occ,
      revenue: available === null ? null : rp * available,
      sold,
      available,
      unsold: available === null ? null : available - sold!,
      lead,
    };
  },
  examples: [
    {
      title: 'RevPAR for a 150-room hotel',
      inputs: { occupancy: 72, adr: 180, rooms: 150 },
      outputs: {
        revparOut: 129.6,
        revenue: 583200,
        sold: 3240,
        available: 4500,
        unsold: 1260,
        lead: 'revparOut',
      },
    },
    {
      title: 'ADR implied by RevPAR',
      inputs: { occupancy: 80, revpar: 100 },
      outputs: { adrOut: 125, revenue: null, lead: 'adrOut' },
    },
    {
      title: 'Occupancy needed for a RevPAR goal',
      inputs: { adr: 200, revpar: 130, rooms: 60, nights: 7 },
      outputs: { occupancyOut: 65, sold: 273, revenue: 54600 },
    },
  ],
  refusals: [
    { inputs: { occupancy: 70 }, message: 'exactly two' },
    { inputs: { occupancy: 70, adr: 100, revpar: 70 }, message: 'exactly two' },
    { inputs: { adr: 100, revpar: 120 }, message: 'can’t exceed' },
  ],
});

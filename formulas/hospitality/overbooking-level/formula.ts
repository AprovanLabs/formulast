import { defineFormula, f } from 'formulast';
import { amount, money, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Overbooking level',
  summary:
    'Finds how many bookings beyond capacity to accept, balancing no-shows against the cost of turning guests away.',
  about:
    'Each booking shows up independently with the same probability, and demand is assumed high enough to fill whatever limit you set. A guest who is served earns the contribution you enter. A guest who is walked earns nothing and costs the walk amount on top, covering relocation, compensation, and goodwill. No-shows earn nothing. Bookings are added while the next one still raises expected profit, or until an optional cap on the chance of walking anyone is reached. Real no-shows are often correlated, as with groups or bad weather, which makes this limit somewhat aggressive.',
  tags: [
    'overbooking',
    'no-show rate',
    'booking limit',
    'walk cost',
    'denied service',
    'hotel',
    'revenue management',
    'how many rooms to overbook',
  ],
  equation:
    'shows S ~ Binomial(b, 1 − no-show rate)\nexpected profit = r × E[min(S, C)] − w × E[max(S − C, 0)]\nadd a booking while P(S ≥ C) < r ÷ (r + w)',
  sources: [
    {
      title:
        'Robert L. Phillips, Pricing and Revenue Optimization, chapter 11 (Stanford University Press, 2005)',
    },
    {
      title:
        'Kalyan T. Talluri and Garrett J. van Ryzin, The Theory and Practice of Revenue Management (2004)',
    },
  ],
  chart: {
    type: 'line',
    table: 'curve',
    x: 'bookings',
    y: ['profit'],
    title: 'Expected profit',
    scale: 'fit',
  },
  inputs: {
    capacity: f.integer({ label: 'Capacity', help: 'Rooms, seats, or tables.', min: 1, max: 5000 }),
    noShow: f.percent({ label: 'No-show rate', min: 0, max: 60 }),
    revenue: amount('Contribution per guest served', { min: 0.01, max: 1e7 }),
    walk: amount('Cost per guest walked', {
      help: 'Costs beyond the lost contribution.',
      min: 0.01,
      max: 1e8,
    }),
    maxRisk: f.optional(
      f.percent({ label: 'Highest acceptable chance of a walk', min: 0, max: 100 }),
    ),
  },
  outputs: {
    limit: f.integer({ label: 'Booking limit' }),
    extra: f.integer({ label: 'Bookings over capacity' }),
    rate: pct('Overbooking rate'),
    risk: pct('Chance of walking at least one guest'),
    walks: num('Expected guests walked', 2),
    filled: num('Expected guests served', 1),
    profit: money('Expected profit'),
    gain: money('Gain over not overbooking'),
    naive: f.integer({ label: 'Limit from average no-shows alone' }),
    curve: f.table({
      label: 'Booking limits compared',
      columns: {
        bookings: f.integer({ label: 'Bookings' }),
        profit: money('Expected profit'),
        risk: pct('Chance of a walk'),
        walks: num('Expected walks', 2),
      },
    }),
  },
  compute: ({ capacity: C, noShow, revenue: r, walk: w, maxRisk }) => {
    const q = 1 - noShow / 100;
    const ratio = r / (r + w);
    const cap = maxRisk === null ? 1 : maxRisk / 100;
    // State for b bookings. The two point masses are carried as logarithms so that
    // they survive underflow when capacity is large.
    const lq = Math.log(q);
    const lm = Math.log(1 - q);
    let lAt = C * lq;
    let lBelow = Math.log(C) + lm + (C - 1) * lq;
    let full = q ** C;
    let over = 0;
    const profitOf = (b: number) => r * (b * q - over) - w * over;
    const riskOf = () => Math.min(1, Math.max(0, full - Math.exp(lAt)));
    const step = (b: number) => {
      over += q * full;
      if (q === 1) return;
      full = Math.min(1, full + q * Math.exp(lBelow));
      // P(S = k | b + 1) = P(S = k | b) × (1 − q)(b + 1) ÷ (b + 1 − k)
      const grow = lm + Math.log(b + 1);
      lAt += grow - Math.log(b + 1 - C);
      lBelow += grow - Math.log(b + 2 - C);
    };
    const rows: { bookings: number; profit: number; risk: number; walks: number }[] = [];
    const record = (b: number) =>
      rows.push({ bookings: b, profit: profitOf(b), risk: riskOf() * 100, walks: over });
    record(C);
    let b = C;
    const most = C + Math.ceil((C * 2) / q) + 50;
    let best = rows[0];
    let after = -1;
    while (b < most) {
      const go = after < 0 && full < ratio;
      step(b);
      b++;
      if (go && riskOf() <= cap + 1e-12) {
        record(b);
        best = rows[rows.length - 1];
        continue;
      }
      if (after < 0) after = Math.max(5, Math.ceil((b - C) / 3));
      record(b);
      if (--after <= 0) break;
    }
    const stride = Math.ceil(rows.length / 40);
    const curve = rows.filter((x, i) => i % stride === 0 || x === best || i === rows.length - 1);
    return {
      limit: best.bookings,
      extra: best.bookings - C,
      rate: ((best.bookings - C) / C) * 100,
      risk: best.risk,
      walks: best.walks,
      filled: best.bookings * q - best.walks,
      profit: best.profit,
      gain: best.profit - rows[0].profit,
      naive: Math.round(C / q),
      curve,
    };
  },
  examples: [
    {
      title: '200-room hotel with 8% no-shows',
      inputs: { capacity: 200, noShow: 8, revenue: 180, walk: 300 },
      outputs: {
        limit: 216,
        extra: 16,
        profit: 35286.25542,
        walks: 1.006968,
        risk: 33.812209,
        gain: 2166.25542,
        naive: 217,
      },
      tolerance: 1e-4,
    },
    {
      title: 'Same hotel, walks on at most 5% of nights',
      inputs: { capacity: 200, noShow: 8, revenue: 180, walk: 300, maxRisk: 5 },
      outputs: { limit: 211, profit: 34900.134928, risk: 4.531244 },
      tolerance: 1e-4,
    },
    {
      title: '100 seats with 16% no-shows',
      inputs: { capacity: 100, noShow: 16, revenue: 130, walk: 260 },
      outputs: { limit: 117, profit: 12447.522877, gain: 1527.522877, filled: 97.436725 },
      tolerance: 1e-4,
    },
    {
      title: 'Large venue',
      inputs: { capacity: 2000, noShow: 10, revenue: 150, walk: 400 },
      outputs: { limit: 2213, gain: 27435.910898 },
      tolerance: 1e-3,
    },
    {
      title: 'Large venue where half don’t show',
      inputs: { capacity: 3000, noShow: 50, revenue: 100, walk: 150 },
      outputs: { limit: 5980, walks: 10.937594, profit: 296265.601576 },
      tolerance: 1e-3,
    },
    {
      title: 'Everyone shows up',
      inputs: { capacity: 50, noShow: 0, revenue: 100, walk: 200 },
      outputs: { limit: 50, extra: 0, gain: 0, risk: 0 },
    },
  ],
});

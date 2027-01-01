import { check, defineFormula, f, steps } from 'formulast';
import { amount, money, need, num, OPENSTAX, text } from '../_shared/fields';

const coef = (label: string, help: string, min: number, def?: number) =>
  f.number({ label, help, min, max: 1e6, default: def });

/** The larger root of 3c q² + 2b q + k = 0, where marginal cost is rising, or null. */
function rising(c: number, b: number, k: number): number | null {
  if (c === 0) return b > 0 && k < 0 ? -k / (2 * b) : null;
  const disc = b * b - 3 * c * k;
  if (disc <= 0) return null;
  const r = Math.sqrt(disc);
  // Avoid cancellation when b > 0.
  const q = b > 0 ? -k / (b + r) : (r - b) / (3 * c);
  return q > 0 ? q : null;
}

export default defineFormula({
  title: 'Cost curves',
  summary:
    'Finds the profit-maximizing output of a firm from its cost function, with average and marginal cost.',
  about:
    'Total cost is F + aQ + bQ² + cQ³. A negative b with a positive c gives the familiar U-shaped curves; leave c at zero for a simpler quadratic. A price taker sells at the market price, while a firm with market power faces a downward-sloping demand curve. Either way the best output is where marginal revenue meets rising marginal cost. If that output cannot cover variable cost, the firm shuts down and loses only its fixed cost. Output is treated as continuous.',
  tags: [
    'marginal cost',
    'average total cost',
    'profit maximization',
    'mr = mc',
    'shutdown point',
    'average variable cost',
    'monopoly profit',
    'total cost function',
    'what output maximizes profit',
  ],
  equation:
    'TC = F + aQ + bQ² + cQ³\nMC = a + 2bQ + 3cQ²\nAVC = a + bQ + cQ²; ATC = AVC + F/Q\nbest Q: MR = MC\nshutdown price = minimum AVC',
  sources: [OPENSTAX],
  inputs: {
    fixed: amount('Fixed cost (F)'),
    a: coef('Linear term (a)', 'Coefficient of Q in total cost.', 0),
    b: coef('Quadratic term (b)', 'Coefficient of Q². Negative in a U-shaped cubic.', -1e6),
    c: coef('Cubic term (c)', 'Coefficient of Q³. Zero for quadratic cost.', 0, 0),
    firm: f.choice({
      label: 'Market',
      default: 'competitive',
      options: { competitive: 'Price taker', power: 'Firm facing its own demand curve' },
    }),
    price: f.optional(
      f.money({
        label: 'Market price',
        min: 0,
        max: 1e9,
        when: { firm: 'competitive' },
      }),
    ),
    choke: f.optional(
      f.money({
        label: 'Demand intercept',
        help: 'Price at which demand is zero, in P = intercept − slope × Q.',
        min: 0.01,
        max: 1e9,
        when: { firm: 'power' },
      }),
    ),
    slope: f.optional(
      f.number({
        label: 'Demand slope',
        help: 'Fall in price for each extra unit sold.',
        min: 1e-6,
        max: 1e6,
        when: { firm: 'power' },
      }),
    ),
  },
  outputs: {
    output: num('Profit-maximizing output'),
    profit: money('Profit'),
    decision: text('Short-run decision'),
    sellPrice: f.optional(money('Selling price')),
    revenue: money('Revenue'),
    totalCost: money('Total cost'),
    marginal: f.optional(money('Marginal cost at that output')),
    average: f.optional(money('Average total cost at that output')),
    shutdown: money('Minimum average variable cost'),
    shutdownAt: num('Output at minimum AVC'),
    breakEven: money('Minimum average total cost'),
    breakEvenAt: num('Output at minimum ATC'),
    schedule: f.table({
      label: 'Cost schedule',
      columns: {
        q: num('Output'),
        mc: money('Marginal cost'),
        atc: money('Average total cost'),
        avc: money('Average variable cost'),
        mr: f.optional(money('Marginal revenue')),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'q',
    y: ['mc', 'atc', 'avc', 'mr'],
    title: 'Cost per unit',
  },
  compute: ({ fixed: F, a, b, c, firm, price, choke, slope }) => {
    check(
      c > 0 || b > 0,
      'With no cubic term, the quadratic term must be positive so that marginal cost rises.',
      'b',
    );
    const avc = (q: number) => a + b * q + c * q * q;
    const mc = (q: number) => a + 2 * b * q + 3 * c * q * q;
    const atc = (q: number) => avc(q) + F / q;
    const shutdownAt = c > 0 && b < 0 ? -b / (2 * c) : 0;
    const shutdown = avc(shutdownAt);
    check(
      shutdown >= -1e-9 * Math.max(1, a),
      'These terms make variable cost negative. Raise a or c, or bring b closer to zero.',
      'b',
    );
    check(
      c === 0 || b >= 0 || a - (b * b) / (3 * c) >= -1e-9 * Math.max(1, a),
      'These terms make marginal cost negative over some range. Raise a or c, or bring b closer to zero.',
      'b',
    );

    // Minimum of ATC where MC = ATC: 2c q³ + b q² = F.
    let breakEvenAt = shutdownAt;
    if (F > 0) {
      const g = (q: number) => 2 * c * q ** 3 + b * q * q - F;
      let lo = shutdownAt;
      let hi = Math.max(1, shutdownAt);
      for (let i = 0; i < 200 && g(hi) < 0; i++) hi *= 2;
      for (let i = 0; i < 200; i++) {
        const mid = (lo + hi) / 2;
        if (g(mid) < 0) lo = mid;
        else hi = mid;
      }
      breakEvenAt = (lo + hi) / 2;
    }

    const A =
      firm === 'competitive'
        ? need(price, 'price', 'the market price')
        : need(choke, 'choke', 'the demand intercept');
    const B = firm === 'competitive' ? 0 : need(slope, 'slope', 'the demand slope');
    let q = rising(c, b + B, a - A) ?? 0;
    if (q > 0 && A - B * q < avc(q)) q = 0;
    const sell = A - B * q;
    const revenue = sell * q;
    const totalCost = F + avc(q) * q;
    const profit = revenue - totalCost;

    const ref = Math.max(q, breakEvenAt, shutdownAt) || (B > 0 ? A / (2 * B) : 10);
    const end = 1.5 * ref;
    const qs = [...new Set([...steps(end / 12, end, 12), ...(q > 0 ? [q] : [])])].sort(
      (x, y) => x - y,
    );
    return {
      output: q,
      profit,
      decision:
        q === 0
          ? 'Shut down: price does not cover variable cost'
          : profit > 1e-9 * Math.max(1, revenue)
            ? 'Produce at a profit'
            : profit < -1e-9 * Math.max(1, revenue)
              ? 'Produce at a loss smaller than shutting down'
              : 'Produce and break even',
      sellPrice: q > 0 ? sell : null,
      revenue,
      totalCost,
      marginal: q > 0 ? mc(q) : null,
      average: q > 0 ? atc(q) : null,
      shutdown: Math.max(0, shutdown),
      shutdownAt,
      breakEven: Math.max(0, atc(breakEvenAt)),
      breakEvenAt,
      schedule: qs.map((x) => ({
        q: x,
        mc: mc(x),
        atc: atc(x),
        avc: avc(x),
        mr: A - 2 * B * x < 0 ? null : A - 2 * B * x,
      })),
    };
  },
  examples: [
    {
      title: 'U-shaped costs for a price taker',
      inputs: { fixed: 100, a: 60, b: -12, c: 1, price: 120 },
      outputs: {
        output: 10,
        revenue: 1200,
        totalCost: 500,
        profit: 700,
        average: 50,
        shutdown: 24,
        shutdownAt: 6,
        breakEvenAt: 7.0158,
        breakEven: 39.2854,
      },
      tolerance: 0.001,
    },
    {
      title: 'Quadratic cost',
      inputs: { fixed: 200, a: 10, b: 2, price: 50 },
      outputs: {
        output: 10,
        profit: 0,
        breakEven: 50,
        breakEvenAt: 10,
        decision: 'Produce and break even',
      },
    },
    {
      title: 'Monopoly with quadratic cost',
      inputs: { fixed: 100, a: 20, b: 5, firm: 'power', choke: 200, slope: 10 },
      outputs: { output: 6, sellPrice: 140, totalCost: 400, profit: 440 },
    },
    {
      title: 'Price below the shutdown point',
      inputs: { fixed: 100, a: 60, b: -12, c: 1, price: 20 },
      outputs: { output: 0, profit: -100, sellPrice: null },
    },
    {
      title: 'Operating at a loss',
      inputs: { fixed: 100, a: 60, b: -12, c: 1, price: 33 },
      outputs: { output: 6.6458, profit: -42.9595 },
      tolerance: 0.001,
    },
  ],
  refusals: [
    { inputs: { fixed: 100, a: 10, b: 2 }, message: 'market price' },
    { inputs: { fixed: 10, a: 10, b: -5, c: 0.1 }, message: 'negative' },
  ],
});

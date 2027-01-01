import { check, defineFormula, f } from 'formulast';
import { showDuration } from '../_shared/units';

/** Chance that at least k of n independent copies are up. */
function atLeast(a: number, n: number, k: number): number {
  if (k === 1) return a === 1 ? 1 : -Math.expm1(n * Math.log1p(-a));
  // dist[j] = chance exactly j copies are up so far.
  let dist = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array<number>(dist.length + 1).fill(0);
    for (let j = 0; j < dist.length; j++) {
      next[j] += dist[j] * (1 - a);
      next[j + 1] += dist[j] * a;
    }
    dist = next;
  }
  // Sum the smaller side to keep precision near 0 and 1.
  let up = 0;
  let down = 0;
  for (let j = 0; j <= n; j++) {
    if (j < k) down += dist[j];
    else up += dist[j];
  }
  return up > 0.5 ? 1 - down : up;
}

export default defineFormula({
  title: 'Composite availability',
  summary:
    'Combines the availability of chained and redundant components into one figure for the system.',
  about:
    'A request that depends on several components in a chain succeeds only when all of them work, so their availabilities multiply. Redundant copies inside one tier help: the tier stays up while at least the required number of copies work. Use one required copy for ordinary failover and a majority, such as 2 of 3, for quorum systems. The model assumes failures are independent and failover is instant, so shared power, networks, and bad deployments make real systems less available than this.',
  tags: [
    'availability',
    'uptime',
    'redundancy',
    'sla',
    'reliability',
    'high availability',
    'sre',
    'quorum',
    'failover',
    'what is my combined uptime',
  ],
  equation:
    'chain = A₁ × A₂ × … × Aₙ\none of n copies = 1 − (1 − A)^n\nk of n = Σ (i ≥ k) C(n, i) A^i (1 − A)^(n − i)',
  sources: [
    {
      title: 'AWS Well-Architected, Availability',
      url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/availability.html',
    },
  ],
  inputs: {
    tiers: f.table({
      label: 'Components in the chain',
      min: 1,
      max: 30,
      help: 'Each row is required. Copies are redundant instances within that row.',
      columns: {
        name: f.text({ label: 'Component', maxLength: 60 }),
        availability: f.percent({ label: 'Availability', min: 0, max: 100 }),
        copies: f.integer({ label: 'Copies', min: 1, max: 50, default: 1 }),
        needed: f.integer({ label: 'Copies needed', min: 1, max: 50, default: 1 }),
      },
    }),
  },
  outputs: {
    overall: f.percent({ label: 'System availability' }),
    perYear: f.text({ label: 'Expected downtime per year' }),
    perMonth: f.text({ label: 'Expected downtime per 30 days' }),
    minutesPerYear: f.number({ label: 'Downtime per year in minutes', unit: 'min' }),
    weakest: f.text({ label: 'Weakest component' }),
    breakdown: f.table({
      label: 'By component',
      columns: {
        name: f.text({ label: 'Component' }),
        tier: f.percent({ label: 'Availability' }),
        downtime: f.text({ label: 'Downtime per year' }),
      },
    }),
  },
  compute: ({ tiers }) => {
    const year = 365 * 86400;
    let total = 1;
    let worst = 0;
    const each = tiers.map((t, i) => {
      const name = t.name.trim() || `Component ${i + 1}`;
      check(t.needed <= t.copies, `${name} needs more copies than it has.`, 'tiers');
      const a = atLeast(t.availability / 100, t.copies, t.needed);
      total *= a;
      return { name, a };
    });
    each.forEach((e, i) => {
      if (e.a < each[worst].a) worst = i;
    });
    return {
      overall: total * 100,
      perYear: showDuration((1 - total) * year),
      perMonth: showDuration((1 - total) * 30 * 86400),
      minutesPerYear: ((1 - total) * year) / 60,
      weakest: each[worst].name,
      breakdown: each.map((e) => ({
        name: e.name,
        tier: e.a * 100,
        downtime: showDuration((1 - e.a) * year),
      })),
    };
  },
  examples: [
    {
      title: 'Three-tier web service',
      inputs: {
        tiers: [
          { name: 'Load balancer', availability: 99.99 },
          { name: 'App servers', availability: 99.5, copies: 3, needed: 1 },
          { name: 'Database', availability: 99.9, copies: 3, needed: 2 },
        ],
      },
      outputs: {
        overall: 99.98968773,
        minutesPerYear: 54.20128446,
        weakest: 'Load balancer',
      },
    },
    {
      title: 'Two components in series',
      inputs: {
        tiers: [
          { name: 'Compute', availability: 99.99, copies: 1, needed: 1 },
          { name: 'Database', availability: 99.99, copies: 1, needed: 1 },
        ],
      },
      outputs: { overall: 99.980001 },
    },
    {
      title: 'Two in parallel',
      inputs: { tiers: [{ name: 'Zone', availability: 99.9, copies: 2, needed: 1 }] },
      outputs: { overall: 99.9999, minutesPerYear: 0.5256 },
    },
    {
      title: 'Quorum of 3 out of 5',
      inputs: { tiers: [{ name: 'Consensus', availability: 95, copies: 5, needed: 3 }] },
      outputs: { overall: 99.8841875 },
    },
  ],
  refusals: [
    {
      inputs: { tiers: [{ name: 'Cache', availability: 99, copies: 2, needed: 3 }] },
      message: 'more copies',
    },
  ],
});

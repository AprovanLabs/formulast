import { defineFormula, f, gcd, sum } from 'formulast';
import { amount, money, name, named, pct } from '../_shared/common';

const EXACT = 12;
const BINS = 2000;
const OUTCOMES = 64;
const EPS = 1e-12;

type Risk = { p: number; loss: number };

/** The smallest loss that the total stays at or under with probability `p`. */
function cover(risks: Risk[], p: number): number {
  const live = risks.filter((r) => r.p > 0 && r.loss !== 0);
  if (live.length <= EXACT) {
    let states: [number, number][] = [[0, 1]];
    for (const r of live) {
      const next: [number, number][] = [];
      for (const [l, q] of states) {
        if (r.p < 1) next.push([l, q * (1 - r.p)]);
        next.push([l + r.loss, q * r.p]);
      }
      states = next;
    }
    states.sort((a, b) => a[0] - b[0]);
    let acc = 0;
    for (const [l, q] of states) {
      acc += q;
      if (acc >= p - EPS) return l;
    }
    return states[states.length - 1][0];
  }

  // Certain risks only shift the total. The largest uncertain ones are kept exact, so that
  // one outsized risk can't coarsen the grid the rest share.
  const base = sum(live.filter((r) => r.p >= 1).map((r) => r.loss));
  const open = live.filter((r) => r.p < 1).sort((a, b) => Math.abs(b.loss) - Math.abs(a.loss));
  let states: [number, number][] = [[base, 1]];
  let taken = 0;
  while (taken < open.length && taken < 40 && states.length * 2 <= OUTCOMES) {
    const r = open[taken];
    const joined = new Map<number, number>();
    for (const [l, q] of states) {
      joined.set(l, (joined.get(l) ?? 0) + q * (1 - r.p));
      joined.set(l + r.loss, (joined.get(l + r.loss) ?? 0) + q * r.p);
    }
    states = [...joined];
    taken++;
  }
  const rest = open.slice(taken);

  const high = sum(rest.map((r) => Math.max(0, r.loss)));
  const low = sum(rest.map((r) => Math.min(0, r.loss)));
  const range = high - low;
  // A common unit of the impacts makes the grid exact when it fits.
  let unit = 0;
  for (const r of rest) {
    const cents = Math.round(Math.abs(r.loss) * 100);
    if (Math.abs(cents - Math.abs(r.loss) * 100) > 1e-4 || cents === 0) {
      unit = 0;
      break;
    }
    unit = gcd(unit, cents);
  }
  const exact = unit > 0 && (range * 100) / unit <= BINS + 1e-6;
  const step = exact ? unit / 100 : range / BINS || 1;
  const cells = (x: number) => (exact ? Math.round(x / step) : x / step);
  const zero = sum(rest.map((r) => (r.loss < 0 ? Math.ceil(cells(-r.loss) - 1e-9) : 0)));
  const size = zero + sum(rest.map((r) => (r.loss > 0 ? Math.ceil(cells(r.loss) - 1e-9) : 0))) + 3;
  let dist = new Float64Array(size);
  let next = new Float64Array(size);
  const origin = zero + 1;
  dist[origin] = 1;
  let lo = origin;
  let hi = origin;
  for (const r of rest) {
    // Splitting an impact between neighboring cells keeps its mean.
    const x = cells(r.loss);
    const near = Math.round(x);
    const s = Math.abs(x - near) < 1e-7 ? near : Math.floor(x);
    const upper = s === near && Math.abs(x - near) < 1e-7 ? 0 : x - s;
    const a = r.p * (1 - upper);
    const b = r.p * upper;
    const stay = 1 - r.p;
    const from = lo + Math.min(0, s);
    const to = hi + Math.max(0, upper > 0 ? s + 1 : s);
    next.fill(0, from, to + 1);
    for (let i = lo; i <= hi; i++) {
      const q = dist[i];
      if (q === 0) continue;
      next[i] += q * stay;
      next[i + s] += q * a;
      if (b > 0) next[i + s + 1] += q * b;
    }
    lo = from;
    hi = to;
    [dist, next] = [next, dist];
  }
  const cdf = new Float64Array(size);
  const last = new Int32Array(size);
  let acc = 0;
  let seen = lo;
  for (let i = lo; i <= hi; i++) {
    acc += dist[i];
    cdf[i] = acc;
    if (dist[i] > 0) seen = i;
    last[i] = seen;
  }
  const at = (i: number) => Math.min(high, Math.max(low, (i - origin) * step));
  let a = Infinity;
  let b = -Infinity;
  for (const [l] of states) {
    a = Math.min(a, l + at(lo));
    b = Math.max(b, l + at(hi));
  }
  const slack = step * 1e-6 + Math.max(Math.abs(a), Math.abs(b)) * 1e-14;
  /** The highest cell of the grid at or under `room`, or -1. */
  const cell = (room: number) => {
    if (room < at(lo) - slack) return -1;
    if (room >= at(hi) - slack) return hi;
    return Math.max(lo, Math.min(hi, Math.floor((room + slack) / step) + origin));
  };
  const below = (x: number) => {
    let total = 0;
    for (const [l, q] of states) {
      const i = cell(x - l);
      if (i >= 0) total += q * (i === hi ? 1 : cdf[i]);
    }
    return total;
  };
  if (below(a) >= p - EPS) return a;
  for (let k = 0; k < 80 && b - a > slack; k++) {
    const mid = (a + b) / 2;
    if (below(mid) >= p - EPS) b = mid;
    else a = mid;
  }
  // Settle on the highest outcome at or under the bound.
  let best = -Infinity;
  for (const [l] of states) {
    const i = cell(b - l);
    if (i >= 0) best = Math.max(best, l + at(last[i]));
  }
  return best;
}

export default defineFormula({
  title: 'Risk expected value',
  summary:
    'Adds up the expected monetary value of a risk register to size a project’s contingency reserve.',
  about:
    'Each risk’s expected monetary value is its probability times its cost if it happens. Threats count as costs and opportunities as savings. Summing them gives the average outcome over many similar projects, which is the usual starting point for a contingency reserve. Because a single project can land well above that average, the reserve needed for a chosen level of confidence is also worked out from the full spread of outcomes, assuming the risks are independent. That figure is exact for up to 12 risks and approximate beyond. Risks nobody has identified belong in a separate management reserve.',
  tags: [
    'expected monetary value',
    'emv',
    'contingency reserve',
    'risk register',
    'risk exposure',
    'project controls',
    'how much contingency',
  ],
  equation:
    'EMV = probability × impact\nnet exposure = Σ EMV of threats − Σ EMV of opportunities\nσ = √Σ p(1 − p) × impact²',
  sources: [
    { title: 'Project Management Institute, A Guide to the Project Management Body of Knowledge' },
  ],
  inputs: {
    risks: f.table({
      label: 'Risk register',
      min: 1,
      max: 100,
      columns: {
        risk: name('Risk'),
        chance: f.percent({ label: 'Probability', min: 0, max: 100 }),
        impact: amount('Impact', { max: 1e11 }),
        kind: f.choice({
          label: 'Type',
          options: { threat: 'Threat', opportunity: 'Opportunity' },
          default: 'threat',
        }),
      },
    }),
    confidence: f.percent({ label: 'Confidence level', min: 50, max: 99.9, default: 80 }),
    budget: f.optional(amount('Project budget', { min: 1 })),
  },
  outputs: {
    exposure: money('Net expected exposure'),
    reserve: money('Reserve at the chosen confidence'),
    threats: money('Expected cost of threats'),
    gains: f.optional(money('Expected gain from opportunities')),
    sd: money('Standard deviation'),
    worst: money('If every threat happens'),
    any: pct('Chance at least one threat happens'),
    share: f.optional(pct('Exposure as a share of budget')),
    total: f.optional(money('Budget plus exposure')),
    ranked: f.table({
      label: 'Ranked risks',
      columns: {
        risk: f.text({ label: 'Risk' }),
        emv: money('Expected cost'),
        share: f.optional(pct('Share of threat exposure', 0)),
      },
    }),
  },
  compute: ({ risks, confidence, budget }) => {
    const rows = risks.map((r, i) => ({
      risk: named(r.risk, i, 'Risk'),
      p: r.chance / 100,
      loss: r.kind === 'threat' ? r.impact : -r.impact,
      threat: r.kind === 'threat',
    }));
    const threats = sum(rows.filter((r) => r.threat).map((r) => r.p * r.loss));
    const gains = sum(rows.filter((r) => !r.threat).map((r) => -r.p * r.loss));
    const exposure = threats - gains;
    const none = rows.reduce((q, r) => (r.threat && r.loss > 0 ? q * (1 - r.p) : q), 1);
    return {
      exposure,
      reserve: Math.max(0, cover(rows, confidence / 100)),
      threats,
      gains: rows.some((r) => !r.threat) ? gains : null,
      sd: Math.sqrt(sum(rows.map((r) => r.p * (1 - r.p) * r.loss ** 2))),
      worst: sum(rows.map((r) => (r.threat && r.p > 0 ? r.loss : 0))),
      any: (1 - none) * 100,
      share: budget === null ? null : (exposure / budget) * 100,
      total: budget === null ? null : budget + exposure,
      ranked: rows
        .map((r) => ({
          risk: r.risk,
          emv: r.p * r.loss,
          share: r.threat && threats > 0 ? ((r.p * r.loss) / threats) * 100 : null,
        }))
        .sort((a, b) => Math.abs(b.emv) - Math.abs(a.emv)),
    };
  },
  examples: [
    {
      title: 'Construction risk register',
      inputs: {
        risks: [
          { risk: 'Ground conditions', chance: 30, impact: 40000 },
          { risk: 'Weather delay', chance: 50, impact: 12000 },
          { risk: 'Permit refused', chance: 10, impact: 100000 },
          { risk: 'Steel price rise', chance: 20, impact: 25000 },
        ],
        budget: 600000,
      },
      outputs: {
        exposure: 33000,
        reserve: 52000,
        sd: 37040.518355,
        worst: 177000,
        any: 74.8,
        share: 5.5,
        total: 633000,
        ranked: [
          { risk: 'Ground conditions', emv: 12000 },
          { emv: 10000 },
          { emv: 6000 },
          { emv: 5000 },
        ],
      },
    },
    {
      title: 'With an opportunity',
      inputs: {
        risks: [
          { risk: 'Vendor slip', chance: 40, impact: 20000 },
          { risk: 'Key engineer leaves', chance: 25, impact: 60000 },
          { risk: 'Reuse of old code', chance: 50, impact: 10000, kind: 'opportunity' },
        ],
        confidence: 90,
      },
      outputs: { exposure: 18000, threats: 23000, gains: 5000, reserve: 60000, any: 55 },
    },
    {
      title: 'Twenty identical coin-flip risks',
      inputs: {
        risks: Array.from({ length: 20 }, (_, i) => ({
          risk: `Risk ${i + 1}`,
          chance: 50,
          impact: 1000,
        })),
      },
      // P(X ≤ 12) = 0.868, P(X ≤ 11) = 0.748 for 20 fair coin flips.
      outputs: { exposure: 10000, reserve: 12000, sd: 2236.067977 },
    },
    {
      title: 'One rare, very large risk',
      inputs: {
        risks: [
          { risk: 'Major failure', chance: 2, impact: 5000000 },
          ...Array.from({ length: 20 }, (_, i) => ({
            risk: `Minor risk ${i + 1}`,
            chance: 50,
            impact: 1000,
          })),
        ],
      },
      // 0.98 × P(X ≤ 11) = 0.733 and 0.98 × P(X ≤ 12) = 0.851.
      outputs: { exposure: 110000, reserve: 12000 },
    },
  ],
});

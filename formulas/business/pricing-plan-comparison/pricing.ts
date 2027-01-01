export type Tier = { upTo: number; price: number };
export type Plan = {
  base: number;
  included: number;
  cap: number;
  volume: boolean;
  tiers: Tier[];
  /** Graduated cost of all earlier tiers. */
  before: number[];
};

export function makePlan(
  base: number,
  included: number,
  cap: number | null,
  volume: boolean,
  tiers: Tier[],
): Plan {
  const before: number[] = [];
  let sum = 0;
  let lo = 0;
  for (const t of tiers) {
    before.push(sum);
    if (t.upTo < Infinity) sum += (t.upTo - lo) * t.price;
    lo = t.upTo;
  }
  return { base, included, cap: cap ?? Infinity, volume, tiers, before };
}

function tierAt(p: Plan, q: number) {
  let k = 0;
  while (q > p.tiers[k].upTo) k++;
  return k;
}

function raw(p: Plan, x: number) {
  const q = x - p.included;
  if (q <= 0) return p.base;
  const k = tierAt(p, q);
  const price = p.tiers[k].price;
  if (p.volume) return p.base + q * price;
  const lo = k ? p.tiers[k - 1].upTo : 0;
  return p.base + p.before[k] + (q - lo) * price;
}

export const bill = (p: Plan, x: number) => Math.min(p.cap, raw(p, x));

/** Usage levels in (from, to] at which a plan's cost starts a new straight piece. */
export function breaks(p: Plan, from: number, to: number): number[] {
  const starts: number[] = [];
  if (p.included > 0) starts.push(p.included + 1);
  for (const t of p.tiers) if (t.upTo < Infinity) starts.push(p.included + t.upTo + 1);
  const out: number[] = [];
  const edges = [0, ...starts];
  for (let k = 0; k < edges.length; k++) {
    const a = edges[k];
    const b = k + 1 < edges.length ? edges[k + 1] - 1 : Infinity;
    if (a > to) break;
    if (b < from) continue;
    if (a > from) out.push(a);
    if (p.cap < Infinity && b > a) {
      const end = Math.min(b, to);
      const c0 = raw(p, a);
      if (c0 < p.cap && raw(p, end) >= p.cap) {
        // First level in this piece that reaches the cap.
        let lo = a;
        let hi = end;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (raw(p, mid) >= p.cap) hi = mid;
          else lo = mid;
        }
        if (hi > from) out.push(hi);
      }
    }
  }
  return out;
}

export type Run = { from: number; to: number; who: number[] };

const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/** Maximal runs of whole usage levels sharing the same cheapest plans. */
export function envelope(plans: Plan[], from: number, to: number, eps: number): Run[] {
  const cuts = new Set<number>([from]);
  for (const p of plans) for (const b of breaks(p, from, to)) cuts.add(b);
  const starts = [...cuts].sort((a, b) => a - b);
  const runs: Run[] = [];
  const n = plans.length;
  const cheapest = (x: number) => {
    const c = plans.map((p) => bill(p, x));
    let m = Infinity;
    for (const v of c) if (v < m) m = v;
    const who: number[] = [];
    for (let i = 0; i < n; i++) if (c[i] - m <= eps) who.push(i);
    return who;
  };
  const add = (a: number, b: number, who: number[]) => {
    const last = runs[runs.length - 1];
    if (last && same(last.who, who)) last.to = b;
    else runs.push({ from: a, to: b, who });
  };

  for (let s = 0; s < starts.length; s++) {
    const a = starts[s];
    const b = s + 1 < starts.length ? starts[s + 1] - 1 : to;
    const first = cheapest(a);
    if (a === b) {
      add(a, b, first);
      continue;
    }
    const c0 = plans.map((p) => bill(p, a));
    const c1 = plans.map((p) => bill(p, b));
    // A plan beaten at both ends by one and the same rival can never be cheapest inside.
    const live: number[] = [];
    for (let i = 0; i < n; i++) {
      let beaten = false;
      for (let j = 0; j < n && !beaten; j++)
        if (j !== i && c0[i] - c0[j] > 2 * eps && c1[i] - c1[j] > 2 * eps) beaten = true;
      if (!beaten) live.push(i);
    }
    if (live.length === 1) {
      add(a, b, first);
      continue;
    }
    const marks = new Set<number>();
    for (let u = 0; u < live.length; u++)
      for (let v = u + 1; v < live.length; v++) {
        const i = live[u];
        const j = live[v];
        const d0 = c0[i] - c0[j];
        const d1 = c1[i] - c1[j];
        if (d0 === d1) continue;
        for (const level of [-eps, 0, eps]) {
          const t = (level - d0) / (d1 - d0);
          if (t < -1e-9 || t > 1 + 1e-9) continue;
          const y = a + Math.floor(t * (b - a));
          for (let k = -1; k <= 2; k++) if (y + k > a && y + k <= b) marks.add(y + k);
        }
      }
    marks.add(b);
    let x = a;
    let who = first;
    for (const y of [...marks].sort((p, q) => p - q)) {
      const there = cheapest(y);
      if (!same(there, who)) {
        add(x, y - 1, who);
        x = y;
        who = there;
      }
    }
    add(x, b, who);
  }
  return runs;
}

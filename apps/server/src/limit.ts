import { BUDGET } from './config';

/** Token buckets per client, holding a bounded number of clients. */
export function createLimiter(perMinute: number, burst: number, max: number, now = Date.now) {
  const buckets = new Map<string, { tokens: number; at: number }>();
  const bucket = (key: string) => {
    const t = now();
    const b = buckets.get(key) ?? { tokens: burst, at: t };
    buckets.delete(key);
    b.tokens = Math.min(burst, b.tokens + ((t - b.at) * perMinute) / 60_000);
    b.at = t;
    buckets.set(key, b);
    if (buckets.size > max) buckets.delete(buckets.keys().next().value!);
    return b;
  };
  /** Milliseconds until `cost` can be spent, or 0. A full bucket covers any cost. */
  const wait = (key: string, cost = 1) => {
    const short = Math.min(cost, burst) - bucket(key).tokens;
    return short > 0 ? Math.ceil((short * 60_000) / perMinute) : 0;
  };
  /** Spends `cost`, which may leave the bucket in debt. */
  const spend = (key: string, cost = 1) => {
    bucket(key).tokens -= cost;
  };
  return { wait, spend };
}

/** What one request costs: the greatest of its floor, its time, and its size. */
export const costOf = (floor: number, ms: number, bytes: number) =>
  Math.max(floor, Math.ceil(ms / BUDGET.unitMs), Math.ceil(bytes / BUDGET.unitBytes));

export interface Refusal {
  wait: number;
  /** True when the budget all clients share ran out. */
  shared: boolean;
}

export interface Ticket {
  /** Raises what this request costs at least, or refuses. */
  reserve(floor: number): Refusal | undefined;
  /** Charges what the request turned out to cost. */
  settle(ms: number, bytes: number): void;
}

/** One limit per client inside one budget for all clients together. */
export function createBudget(perMinute: number, totalPerMinute: number, now = Date.now) {
  const burst = Math.min(BUDGET.burst, perMinute);
  const each = createLimiter(perMinute, burst, BUDGET.clients, now);
  const all = createLimiter(
    totalPerMinute,
    Math.max(burst, totalPerMinute * BUDGET.totalBurstMinutes),
    1,
    now,
  );
  const ALL = '*';
  return (client: string): Ticket | Refusal => {
    const spend = (n: number) => {
      each.spend(client, n);
      all.spend(ALL, n);
    };
    const pay = (n: number): Refusal | undefined => {
      const mine = each.wait(client, n);
      if (mine) return { wait: mine, shared: false };
      const ours = all.wait(ALL, n);
      if (ours) return { wait: ours, shared: true };
      spend(n);
    };
    const no = pay(1);
    if (no) return no;
    let paid = 1;
    return {
      reserve(floor) {
        if (floor <= paid) return undefined;
        const no = pay(floor - paid);
        if (!no) paid = floor;
        return no;
      },
      settle(ms, bytes) {
        const cost = costOf(paid, ms, bytes);
        spend(cost - paid);
        paid = cost;
      },
    };
  };
}

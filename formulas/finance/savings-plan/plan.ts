import { annuity, growth, sinking } from 'formulast/lib/money';

export interface Goal {
  name: string;
  target: number;
  saved: number;
  /** Deposits that arrive on or before the due date. */
  months: number;
}

export type Order = 'deadline' | 'even' | 'listed';

export interface Outcome {
  /** Balance on the due date. */
  atDue: number;
  /** Month the goal needed no more deposits, or null. */
  funded: number | null;
  /** Month the money leaves the plan, or null if it never does. */
  closed: number | null;
  first: number;
  deposited: number;
  interest: number;
}

const dust = (g: Goal) => 1e-9 * Math.max(1, g.target, g.saved);

/** Indexes of goals, earliest deadline first, ties in listed order. */
export const byDeadline = (goals: Goal[]) =>
  goals.map((_, j) => j).sort((a, b) => goals[a].months - goals[b].months || a - b);

/** What deposits must add to a goal by its due date. */
export const gapOf = (g: Goal, r: number) => {
  const gap = g.target - g.saved * (1 + growth(r, g.months));
  return gap <= dust(g) ? 0 : gap;
};

/**
 * The least level deposit that funds every goal on time when the earliest deadline is
 * served first, or goals are served in the order of `queue`. Null when a goal falls short
 * before any deposit arrives.
 */
export function leastDeposit(
  goals: Goal[],
  r: number,
  queue = byDeadline(goals),
): { amount: number | null; binding: number } {
  let owed = 0;
  let amount = 0;
  let binding = -1;
  for (const j of queue) {
    const g = goals[j];
    const gap = gapOf(g, r);
    if (!gap) continue;
    if (g.months === 0) return { amount: null, binding: j };
    owed += gap / (1 + growth(r, g.months));
    const need = owed / annuity(r, g.months);
    if (need > amount) [amount, binding] = [need, j];
  }
  return { amount, binding };
}

/**
 * The least level deposit that funds every goal on time under the chosen split. Shares are
 * scaled down together, so the shared split needs the sum of each goal's own level deposit.
 */
export function depositFor(goals: Goal[], r: number, order: Order): number | null {
  const least = leastDeposit(goals, r, order === 'listed' ? goals.map((_, j) => j) : undefined);
  if (order !== 'even' || least.amount === null) return least.amount;
  return goals.reduce((t, g) => {
    const gap = gapOf(g, r);
    return gap ? t + gap / sinking(r, g.months) : t;
  }, 0);
}

/** Runs the plan by month for at most `limit` months. */
export function simulate(
  goals: Goal[],
  monthly: number,
  r: number,
  order: Order,
  keepGoing: boolean,
  limit: number,
) {
  const queue = order === 'listed' ? goals.map((_, j) => j) : byDeadline(goals);
  const bal = goals.map((g) => g.saved);
  const out: Outcome[] = goals.map(() => ({
    atDue: 0,
    funded: null,
    closed: null,
    first: 0,
    deposited: 0,
    interest: 0,
  }));
  /** Balances after each month's deposit, before that month's payouts. */
  const history: number[][] = [];
  const last = Math.max(...goals.map((g) => g.months));
  let spare = 0;

  for (let m = 0; m <= limit; m++) {
    if (m > 0) {
      let left = monthly;
      const open = queue.filter((j) => out[j].closed === null);
      for (const j of open) {
        const gain = bal[j] * r;
        bal[j] += gain;
        out[j].interest += gain;
      }
      // The most a goal can use now and still just reach its target on time.
      const room = (j: number) => {
        const g = goals[j];
        const ahead = Math.max(0, g.months - m);
        const x = g.target / (1 + growth(r, ahead)) - bal[j];
        return x <= dust(g) ? 0 : x;
      };
      const give = (j: number, v: number) => {
        const x = Math.max(0, Math.min(v, left, room(j)));
        bal[j] += x;
        left -= x;
        out[j].deposited += x;
        if (m === 1) out[j].first += x;
      };
      if (order === 'even') {
        for (const j of open) if (goals[j].months < m) give(j, left);
        const live = open.filter((j) => goals[j].months >= m);
        const level = live.map((j) => {
          const k = goals[j].months - m + 1;
          const gap = goals[j].target - bal[j] * (1 + growth(r, k - 1));
          return gap <= dust(goals[j]) ? 0 : gap / sinking(r, k);
        });
        const total = level.reduce((t, v) => t + v, 0);
        const share = total > left ? left / total : 1;
        live.forEach((j, n) => {
          give(j, level[n] * share);
        });
      }
      for (const j of open) give(j, left);
      if (m <= last) spare += Math.max(0, left);
    }
    history.push(bal.map((b, j) => (out[j].closed === null ? b : 0)));
    let waiting = false;
    goals.forEach((g, j) => {
      const o = out[j];
      if (o.closed !== null) return;
      const full = bal[j] >= g.target - dust(g);
      // Funded once what is there grows to the target by the due date.
      const set = bal[j] * (1 + growth(r, Math.max(0, g.months - m))) >= g.target - dust(g);
      if (set && o.funded === null) o.funded = m;
      if (m === g.months) o.atDue = bal[j];
      if (m >= g.months && (full || !keepGoing)) {
        o.closed = m;
      } else waiting = true;
    });
    if (!waiting && m >= last) break;
  }
  return { out, history, spare };
}

import { check, compose } from 'formulast';
import dilution from '../equity-dilution/formula';
import conversion from '../safe-conversion/formula';

export interface Safe {
  amount: number;
  cap: number;
  discount: number;
}
export interface Terms {
  name: string;
  preMoney: number;
  investment: number;
  /** Target unissued pool as a share of the company after the round, 0 to 1. */
  pool: number;
  field: string;
}
export interface Priced {
  price: number;
  total: number;
  added: number;
  bought: number;
  postMoney: number;
  safes: { basis: string; at: number; count: number }[];
}

const MOST_SHARES = 1e12;

/**
 * Prices one round. The unissued pool already there counts toward the target, and any
 * top-up sits in the pre-money unless `after` puts it after the new money.
 */
export function priceRound(
  t: Terms,
  shares: number,
  unissued: number,
  safes: Safe[],
  after: boolean,
): Priced {
  const { preMoney, investment, pool, field } = t;
  check(
    shares <= MOST_SHARES,
    `More than a trillion shares exist before ${t.name}. Start with fewer shares.`,
    field,
  );
  const post = preMoney + investment;
  const inv = investment / post;
  const room = 1 - inv - pool;
  const tooBig = `The new money and option pool in ${t.name} leave too little for existing holders. Lower the pool or the investment.`;

  const solve = (fresh: number): Priced => {
    const pct = Math.min(50, Math.max(0, fresh * 100));
    if (!safes.length) {
      check(1 - inv - fresh > 0.01, tooBig, field);
      const r = compose(dilution, { preMoney, investment, shares, owned: 0, pool: pct }, field);
      const total = r.postMoney / r.price;
      return {
        price: r.price,
        total,
        added: (total * pct) / 100,
        bought: investment / r.price,
        postMoney: r.postMoney,
        safes: [],
      };
    }
    check(1 - (fresh * post) / preMoney > 0.01, tooBig, field);
    const r = compose(
      conversion,
      {
        shares,
        safes: safes.map((s) => ({ amount: s.amount, cap: s.cap, discount: s.discount })),
        preMoney,
        investment,
        pool: pct,
      },
      { safes: 'safes', '*': field },
    );
    return {
      price: r.price,
      total: r.total,
      added: (r.total * pct) / 100,
      bought: investment / r.price,
      postMoney: post,
      safes: r.conversions.map((c) => ({ basis: c.basis, at: c.at, count: c.count })),
    };
  };

  const plain = solve(0);
  if (unissued >= pool * plain.total) return plain;

  if (after) {
    const added = (pool * plain.total - unissued) / (1 - pool);
    return { ...plain, added, total: plain.total + added };
  }
  check(room > 0.01, tooBig, field);

  // With C shares before the top-up, C + A = (1 − inv)·T and U + A = pool·T.
  const fresh = (c: number) => Math.max(0, pool - (unissued * room) / (c - unissued));
  const base = (r: Priced) => shares + r.safes.reduce((s, x) => s + x.count, 0);
  let a = fresh(base(plain));
  let r = solve(a);
  if (unissued === 0 || !safes.length) return r;
  // Discounted SAFEs depend on the round price, which depends on the top-up. More top-up
  // means more SAFE shares and so still more top-up; plain substitution climbs to the
  // balance, and bisection inside the bracket takes over if that is slow.
  let [lo, hi] = [0, pool];
  for (let i = 0; i < 120; i++) {
    const next = fresh(base(r));
    const gap = next - a;
    if (Math.abs(gap) <= 1e-14) return r;
    if (gap > 0) lo = a;
    else hi = a;
    a = i < 40 && next > lo && next < hi ? next : (lo + hi) / 2;
    r = solve(a);
  }
  check(
    Math.abs(fresh(base(r)) - a) < 1e-9,
    `No stable price fits ${t.name}. Adjust the pool or the SAFEs.`,
    field,
  );
  return r;
}

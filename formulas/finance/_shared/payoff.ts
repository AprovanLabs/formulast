import { f } from 'formulast';

/** An amount that is hidden when absent. */
export const maybe = (label: string, help?: string) => f.optional(f.money({ label, help }));

export const LENDER = 'An estimate for planning. Your lender’s figures may differ.';

export const HORIZON = 600;

/**
 * Pays a fixed amount each month until the balance is gone. `rateAt` gives the monthly rate
 * for month `m`, counted from 0. `balances[m]` is what is owed after `m` months.
 */
export function payDown(balance: number, pay: number, rateAt: (m: number) => number) {
  const dust = 1e-9 * Math.max(1, balance);
  const balances = [balance];
  let interest = 0;
  let left = balance;
  let months = 0;
  while (left > dust && months < HORIZON) {
    const due = left * rateAt(months);
    interest += due;
    left = left + due - Math.min(left + due, pay);
    if (left <= dust) left = 0;
    balances.push(left);
    months++;
  }
  return { months, interest, balances, finished: left === 0 };
}

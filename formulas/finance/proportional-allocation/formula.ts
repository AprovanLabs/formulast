import { check, defineFormula, f, formatNumber } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { currencyInput, inCurrency } from 'formulast/lib/money';
import { decimal, type Method, pow10, scaled, split } from './allocate';

const MAX = 1e12;

const money = (label: string, help?: string) => f.money({ label, help, follows: inCurrency() });

const methods: Record<Method, string> = {
  remainder: 'Largest remainder',
  webster: 'Webster (Sainte-Laguë)',
  jefferson: 'Jefferson (D’Hondt)',
  largest: 'Difference to largest share',
};

/** Cents as a decimal string. */
function fixed(c: bigint, places: number) {
  const neg = c < 0n;
  const s = (neg ? -c : c).toString().padStart(3, '0');
  const body = places ? `${s.slice(0, -2)}.${s.slice(-2)}` : s.slice(0, -2);
  return `${neg ? '-' : ''}${body}`;
}

const cents = (x: number) => {
  const d = decimal(x);
  return d.places > 2 ? null : d.n * pow10(2 - d.places);
};

const toNum = (c: bigint) => Number(fixed(c, 2));

const share = (name: string, weight: number) => ({ name, weight });
const parties = [
  share('Party A', 100000),
  share('Party B', 80000),
  share('Party C', 30000),
  share('Party D', 20000),
];

export default defineFormula({
  title: 'Proportional allocation',
  summary: 'Splits an amount by weights into rounded shares that add up exactly to the total.',
  about:
    'Use this to split bills, budgets, or costs pro rata. Largest remainder rounds every share down and gives leftover increments to the biggest remainders. Webster and Jefferson hand out increments one at a time by highest average; Jefferson favors larger weights. "Difference to largest share" rounds each share to nearest and puts the whole difference on the largest weight. Ties go to the earlier row. A negative amount mirrors the positive split. If all weights are negative, their sizes are used. With mixed signs, shares follow each weight’s sign over the net total, which must be positive, and only largest remainder and difference to largest share apply. Arithmetic is exact. Increments go down to 0.01, or 1 for yen.',
  tags: [
    'pro rata',
    'prorate',
    'allocation',
    'split by percentage',
    'largest remainder',
    'apportionment',
    'cost allocation',
    'rounding',
    'split expenses',
    'how to split an amount evenly',
  ],
  equation:
    'exact share = amount × weight ÷ Σ weights\nlargest remainder: floor each share, then +1 to the largest remainders\nJefferson priority = weight ÷ (k + 1)\nWebster priority = weight ÷ (2k + 1)',
  sources: [
    {
      title:
        'Balinski and Young, Fair Representation: Meeting the Ideal of One Man, One Vote, 1982',
    },
    {
      title: 'Largest remainder method (Wikipedia)',
      url: 'https://en.wikipedia.org/wiki/Largest_remainder_method',
    },
    { title: 'D’Hondt method (Wikipedia)', url: 'https://en.wikipedia.org/wiki/D%27Hondt_method' },
  ],
  inputs: {
    amount: f.money({
      label: 'Amount to split',
      min: -MAX,
      max: MAX,
      follows: inCurrency(),
    }),
    shares: f.table({
      label: 'Shares',
      help: 'Weights can be percentages, ratios, hours, square feet, or any other measure.',
      min: 1,
      max: 200,
      columns: {
        name: f.text({ label: 'Name', maxLength: 60, default: '' }),
        weight: f.number({ label: 'Weight', min: -MAX, max: MAX }),
      },
    }),
    increment: f.optional(
      f.money({
        label: 'Round to',
        help: 'Such as 0.05, 0.25, 1, or 100. Blank uses 0.01, or 1 for yen.',
        min: 0.01,
        max: 1e9,
        follows: inCurrency(),
      }),
    ),
    method: f.choice({ label: 'Rounding method', options: methods, default: 'remainder' }),
    snap: f.boolean({
      label: 'Round the amount to the increment',
      help: 'Off, an amount that is not a whole multiple of the increment is refused. On, it is rounded to the nearest multiple.',
      default: false,
      advanced: true,
    }),
    currency: currencyInput(),
  },
  outputs: {
    biggest: money('Largest share'),
    biggestName: f.text({ label: 'Goes to' }),
    allocated: money('Total allocated'),
    note: f.optional(f.text({ label: 'Note' })),
    allocation: f.table({
      label: 'Allocation',
      columns: {
        name: f.text({ label: 'Name' }),
        percent: f.percent({ label: 'Weight share' }),
        exact: money('Exact share'),
        amount: money('Allocated'),
        adjust: f.number({
          label: 'Rounding',
          decimals: 4,
          help: 'Allocated minus exact share.',
        }),
      },
    }),
    csv: f.code({ label: 'Allocation as CSV', syntax: 'csv', maxLength: 40000 }),
  },
  chart: {
    type: 'bar',
    table: 'allocation',
    x: 'name',
    y: ['amount'],
    title: 'Allocated shares',
  },
  compute: ({ amount, shares, increment, method, snap, currency }) => {
    const places = currency === 'JPY' ? 0 : 2;
    const step = increment === null ? (places ? 1n : 100n) : cents(increment);
    check(step !== null, 'Use an increment with at most two decimal places.', 'increment');
    check(places || step % 100n === 0n, 'Use a whole-number increment for yen.', 'increment');

    const notes: string[] = [];
    const d = decimal(amount);
    const mag = d.n < 0n ? -d.n : d.n;
    const extra = Math.max(0, d.places - 2);
    const num = mag * pow10(Math.max(0, 2 - d.places));
    const den = step * pow10(extra);
    let units = num / den;
    const rem = num % den;
    if (rem !== 0n) {
      const sign = amount < 0 ? '-' : '';
      check(
        snap,
        `${formatNumber(amount)} is not a multiple of ${fixed(step, places)}. Try ${sign}${fixed(units * step, places)} or ${sign}${fixed((units + 1n) * step, places)}, or allow rounding the amount under more options.`,
        'amount',
      );
      if (2n * rem >= den) units += 1n;
      notes.push(`The amount was rounded to ${sign}${fixed(units * step, places)}.`);
    }

    shares.forEach((s, i) => {
      check(
        s.weight === 0 || Math.abs(s.weight) >= 1e-9,
        `The weight in row ${i + 1} is too close to zero. Use 0 or at least 0.000000001.`,
        'shares',
      );
    });
    let w = scaled(shares.map((s) => s.weight));
    const pos = w.some((x) => x > 0n);
    const neg = w.some((x) => x < 0n);
    check(pos || neg, 'Give at least one share a weight other than zero.', 'shares');
    if (!pos) {
      w = w.map((x) => -x);
      notes.push('All weights are negative, so their sizes set the proportions.');
    }
    const W = w.reduce((t, x) => t + x, 0n);
    if (pos && neg) {
      check(W > 0n, 'With mixed signs, the weights must add up to more than zero.', 'shares');
      check(
        method === 'remainder' || method === 'largest',
        `${methods[method]} works only when all weights have the same sign. Use largest remainder.`,
        'method',
      );
      notes.push('Mixed signs: each share is the amount times its weight over the net total.');
    }

    const parts = split(units, w, method);
    if (!(pos && neg))
      check(
        parts.every((p) => p >= 0n),
        'The rounding difference is bigger than the largest share. Use largest remainder.',
        'method',
      );
    const sgn = amount < 0 ? -1n : 1n;
    const totalC = units * step * sgn;
    const totalN = toNum(totalC);

    let top = 0;
    const Wf = Number(W);
    const allocation = parts.map((p, i) => {
      if (p > parts[top]) top = i;
      const ratio = Number(w[i]) / Wf;
      const exact = totalN * ratio;
      const got = toNum(p * step * sgn);
      check(
        Math.abs(exact) < 1e15,
        'The net total of the weights is too small next to the weights themselves.',
        'shares',
      );
      const adj = got - exact;
      return {
        name: shares[i].name.trim() || `Share ${i + 1}`,
        percent: ratio * 100,
        exact: exact === 0 ? 0 : exact,
        amount: got,
        adjust: Math.abs(adj) <= 1e-13 * Math.max(1, Math.abs(exact)) ? 0 : adj,
      };
    });

    return {
      biggest: allocation[top].amount,
      biggestName: allocation[top].name,
      allocated: totalN,
      note: notes.length ? notes.join(' ') : null,
      allocation,
      csv: writeCsv([
        ['Name', 'Weight', 'Allocated'],
        ...allocation.map((a, i) => [
          a.name,
          shares[i].weight,
          fixed(parts[i] * step * sgn, places),
        ]),
      ]),
    };
  },
  checks: {
    'Shares add up exactly': (o) => {
      let s = 0;
      for (const a of o.allocation) s += Math.round(a.amount * 100);
      return Math.abs(s - Math.round(o.allocated * 100)) <= (Math.abs(s) > 1e13 ? 4 : 0);
    },
  },
  probes: (['remainder', 'webster', 'jefferson', 'largest'] as Method[]).map((method) => ({
    amount: 999999999999.99,
    method,
    shares: Array.from({ length: 200 }, (_, i) => share(`S${i}`, ((i * 7919) % 1000) + 0.123)),
  })),
  examples: [
    {
      title: 'Rent split by room size',
      inputs: {
        amount: 2500,
        increment: 0.05,
        shares: [share('Ana', 240), share('Ben', 190), share('Chen', 140)],
      },
      outputs: {
        biggest: 1052.6,
        biggestName: 'Ana',
        allocation: [{ amount: 1052.6 }, { amount: 833.35 }, { amount: 614.05 }],
      },
    },
    {
      title: 'One hundred split three ways',
      inputs: { amount: 100, shares: [share('A', 1), share('B', 1), share('C', 1)] },
      outputs: {
        allocated: 100,
        allocation: [{ amount: 33.34 }, { amount: 33.33 }, { amount: 33.33 }],
      },
    },
    {
      title: 'D’Hondt textbook example',
      inputs: { amount: 8, increment: 1, method: 'jefferson', shares: parties },
      outputs: { allocation: [{ amount: 4 }, { amount: 3 }, { amount: 1 }, { amount: 0 }] },
    },
    {
      title: 'Same votes with Sainte-Laguë',
      inputs: { amount: 8, increment: 1, method: 'webster', shares: parties },
      outputs: { allocation: [{ amount: 3 }, { amount: 3 }, { amount: 1 }, { amount: 1 }] },
    },
    {
      title: 'Refund in yen, difference to largest',
      inputs: {
        amount: -1000.4,
        method: 'largest',
        snap: true,
        currency: 'JPY',
        shares: [share('Design', 1), share('Build', 4), share('Test', 1), share('Ops', 1)],
      },
      outputs: {
        allocated: -1000,
        allocation: [{ amount: -143 }, { amount: -571 }, { amount: -143 }, { amount: -143 }],
      },
    },
    {
      title: 'Overhead with a credit department',
      inputs: {
        amount: 100,
        currency: 'EUR',
        shares: [share('Sales', 5), share('Support', 3), share('Returns', -2)],
      },
      outputs: { allocation: [{ amount: 83.33 }, { amount: 50 }, { amount: -33.33 }] },
    },
  ],
  refusals: [
    {
      inputs: { amount: 10.03, increment: 0.05, shares: [share('A', 1)] },
      message: 'not a multiple',
    },
    {
      inputs: { amount: 10, method: 'jefferson', shares: [share('A', 3), share('B', -1)] },
      message: 'same sign',
    },
  ],
});

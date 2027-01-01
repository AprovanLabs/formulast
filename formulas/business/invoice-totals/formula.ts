import { check, defineFormula, f } from 'formulast';
import { currencyInput, inCurrency } from 'formulast/lib/money';

const CODES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'JPY', 'CHF'];
const cur = inCurrency(CODES);
const money = (label: string, help?: string) => f.money({ label, help, follows: cur });

/** Inputs carry four decimal places. */
const S = 10000n;
const fixed = (x: number) => BigInt(Math.round(x * 10000));
const abs = (x: bigint) => (x < 0n ? -x : x);

/** n ÷ d rounded to a whole number, d > 0. */
function divide(n: bigint, d: bigint, even: boolean): bigint {
  const a = abs(n);
  let q = a / d;
  const twice = (a % d) * 2n;
  if (twice > d || (twice === d && (!even || q % 2n === 1n))) q += 1n;
  return n < 0n ? -q : q;
}

/** Splits `total` in proportion to `weights` (all ≥ 0) by largest remainder. */
function spread(total: bigint, weights: bigint[]): bigint[] {
  const whole = weights.reduce((a, b) => a + b, 0n);
  if (total === 0n || whole === 0n) return weights.map(() => 0n);
  const t = abs(total);
  const parts = weights.map((w) => (t * w) / whole);
  const rest = weights.map((w) => (t * w) % whole);
  let left = Number(t - parts.reduce((a, b) => a + b, 0n));
  const order = weights
    .map((_, i) => i)
    .sort((a, b) => (rest[a] === rest[b] ? a - b : rest[a] > rest[b] ? -1 : 1));
  for (let i = 0; left > 0; i++, left--) parts[order[i]] += 1n;
  return total < 0n ? parts.map((p) => -p) : parts;
}

const add = (xs: bigint[]) => xs.reduce((a, b) => a + b, 0n);

/** Rounds each n ÷ d so the parts add up to `total`, moving no part by a whole unit or more. */
function apportion(total: bigint, nums: bigint[], d: bigint): bigint[] {
  const parts = nums.map((n) => (n >= 0n ? n / d : -((-n + d - 1n) / d)));
  const rest = nums.map((n, i) => n - parts[i] * d);
  let left = Number(total - add(parts));
  const order = nums
    .map((_, i) => i)
    .sort((a, b) => (rest[a] === rest[b] ? a - b : rest[a] > rest[b] ? -1 : 1));
  for (let i = 0; left > 0; i++, left--) parts[order[i]] += 1n;
  return parts;
}

export default defineFormula({
  title: 'Invoice totals',
  summary:
    'Totals an invoice from line items with discounts and mixed tax rates, rounding per line or per rate.',
  about:
    'Add each item with its quantity and unit price. Lines use the main tax rate unless you give them their own, so standard, reduced, and zero-rated goods can share one invoice. A line discount comes off first, then any discount on the whole invoice is spread across the lines in proportion. Each line amount is rounded to the cent, or to the yen. Tax is then rounded either on every line or once for each tax rate, as European e-invoices do, which can move the total by a cent or two. When prices already include tax, the tax is taken out of them. A negative quantity or price works as a credit. Quantities, prices, and rates are read to four decimal places.',
  tags: [
    'invoice',
    'invoice total',
    'quote',
    'line items',
    'sales tax',
    'vat',
    'discount',
    'tax rounding',
    'how much is my invoice',
  ],
  equation:
    'line = quantity × price × (1 − discount)\ntax added = net × rate\ntax included = gross × rate ÷ (1 + rate)\ntotal = net + tax',
  sources: [
    {
      title: 'EN 16931 rule BR-CO-17: VAT per category, as published by Peppol',
      url: 'https://docs.peppol.eu/poacc/billing/3.0/rules/ubl-tc434/BR-CO-17/',
    },
  ],
  caution:
    'Totals follow the rates and rounding you choose. Tax rules on rounding and discounts vary by country, so check yours before issuing an invoice.',
  inputs: {
    lines: f.table({
      label: 'Line items',
      help: 'Leave a tax rate empty to use the main rate.',
      min: 1,
      max: 100,
      columns: {
        item: f.text({ label: 'Item', maxLength: 80, default: '' }),
        quantity: f.number({ label: 'Qty', min: -1e6, max: 1e6, default: 1 }),
        price: f.money({ label: 'Unit price', min: -1e8, max: 1e8, decimals: 2, follows: cur }),
        discount: f.percent({ label: 'Discount', min: 0, max: 100, default: 0 }),
        rate: f.optional(f.percent({ label: 'Tax rate', min: 0, max: 100 })),
      },
    }),
    taxRate: f.percent({
      label: 'Main tax rate',
      help: 'Applies to every line without its own rate.',
      min: 0,
      max: 100,
      default: 0,
    }),
    overall: f.percent({ label: 'Discount on whole invoice', min: 0, max: 100, default: 0 }),
    included: f.boolean({ label: 'Prices include tax', default: false }),
    rounding: f.choice({
      label: 'Round tax',
      default: 'line',
      options: { line: 'On each line', rate: 'Once per tax rate' },
    }),
    halves: f.choice({
      label: 'Exact halves round',
      default: 'up',
      advanced: true,
      options: { up: 'Away from zero', even: 'To the even cent' },
    }),
    currency: currencyInput(CODES),
  },
  outputs: {
    total: money('Total due'),
    subtotal: money('Subtotal before discounts'),
    discounts: money('Discounts'),
    net: money('Net before tax'),
    tax: money('Tax'),
    effective: f.percent({ label: 'Effective tax rate', decimals: 2 }),
    byRate: f.table({
      label: 'Tax by rate',
      columns: {
        rate: f.percent({ label: 'Rate' }),
        net: money('Net'),
        tax: money('Tax'),
        gross: money('Gross'),
      },
    }),
    items: f.table({
      label: 'Lines',
      columns: {
        item: f.text({ label: 'Item' }),
        discount: money('Discount'),
        net: money('Net'),
        rate: f.percent({ label: 'Rate' }),
        tax: money('Tax'),
        gross: money('Total'),
      },
    }),
  },
  compute: ({ lines, taxRate, overall, included, rounding, halves, currency }) => {
    const unit = currency === 'JPY' ? 1 : 100;
    const even = halves === 'even';
    const out = (x: bigint) => Number(x) / unit;
    const FULL = 100n * S;
    const share = (x: bigint, p: bigint) => divide(x * p, FULL, even);
    const taxOn = (x: bigint, r: bigint) => divide(x * r, included ? FULL + r : FULL, even);

    const gross = lines.map((l) =>
      divide(fixed(l.quantity) * fixed(l.price) * BigInt(unit), S * S, even),
    );
    const off = lines.map((l, i) => share(gross[i], fixed(l.discount)));
    const after = gross.map((g, i) => g - off[i]);
    const whole = share(add(after), fixed(overall));
    check(
      fixed(overall) === 0n || after.every((x) => x >= 0n),
      'A discount on the whole invoice needs every line to be zero or more. Remove the credit lines or discount lines one by one.',
      'overall',
    );
    const extra = spread(whole, after);
    const base = after.map((x, i) => x - extra[i]);
    const rate = lines.map((l) => fixed(l.rate ?? taxRate));

    const groups = new Map<bigint, number[]>();
    rate.forEach((r, i) => {
      const g = groups.get(r);
      if (g) g.push(i);
      else groups.set(r, [i]);
    });
    const taxes = base.map((b, i) => taxOn(b, rate[i]));
    const keys = [...groups.keys()].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
    const netOf = (b: bigint, t: bigint) => (included ? b - t : b);
    const byRate = keys.map((r) => {
      const ix = groups.get(r)!;
      const b = add(ix.map((i) => base[i]));
      let t = add(ix.map((i) => taxes[i]));
      if (rounding === 'rate') {
        t = taxOn(b, r);
        // Share the group's tax among its lines so the lines still add up.
        const same = ix.every((i) => base[i] >= 0n) || ix.every((i) => base[i] <= 0n);
        if (same) {
          const parts = spread(
            t,
            ix.map((i) => abs(base[i])),
          );
          ix.forEach((i, k) => {
            taxes[i] = parts[k];
          });
        } else {
          const parts = apportion(
            t,
            ix.map((i) => base[i] * r),
            included ? FULL + r : FULL,
          );
          ix.forEach((i, k) => {
            taxes[i] = parts[k];
          });
        }
      }
      const n = netOf(b, t);
      return { rate: Number(r) / 10000, net: out(n), tax: out(t), gross: out(n + t) };
    });
    const tax = add(taxes);
    const net = netOf(add(base), tax);
    return {
      total: out(net + tax),
      subtotal: out(add(gross)),
      discounts: out(add(off) + whole),
      net: out(net),
      tax: out(tax),
      effective: net === 0n ? 0 : (Number(tax) / Number(net)) * 100,
      byRate,
      items: lines.map((l, i) => {
        const n = netOf(base[i], taxes[i]);
        return {
          item: l.item.trim() || `Line ${i + 1}`,
          discount: out(off[i] + extra[i]),
          net: out(n),
          rate: Number(rate[i]) / 10000,
          tax: out(taxes[i]),
          gross: out(n + taxes[i]),
        };
      }),
    };
  },
  checks: {
    'Lines add up to the total': (o) =>
      Math.abs(o.items.reduce((s, l) => s + l.gross, 0) - o.total) < 0.005 &&
      Math.abs(o.byRate.reduce((s, l) => s + l.tax, 0) - o.tax) < 0.005,
    'Net plus tax is the total': (o) => Math.abs(o.net + o.tax - o.total) < 0.005,
  },
  examples: [
    {
      title: 'Consulting invoice',
      inputs: {
        lines: [
          { item: 'Design work (hours)', quantity: 12, price: 85 },
          { item: 'Workshop', quantity: 1, price: 1200, discount: 10 },
          { item: 'Printed guides', quantity: 3, price: 49.99, rate: 0 },
        ],
        taxRate: 20,
      },
      outputs: {
        total: 2669.97,
        subtotal: 2369.97,
        discounts: 120,
        net: 2249.97,
        tax: 420,
        byRate: [
          { rate: 20, net: 2100, tax: 420 },
          { rate: 0, net: 149.97, tax: 0 },
        ],
      },
    },
    {
      title: 'Tax included, with an overall discount',
      inputs: {
        lines: [
          { item: 'Lamp', quantity: 2, price: 59.99 },
          { item: 'Notebook', quantity: 5, price: 3.49, rate: 5 },
          { item: 'Chair', quantity: 1, price: 120, discount: 15 },
        ],
        taxRate: 20,
        overall: 10,
        included: true,
        rounding: 'rate',
        currency: 'EUR',
      },
      outputs: {
        subtotal: 257.43,
        discounts: 41.94,
        net: 181.44,
        tax: 34.05,
        total: 215.49,
        byRate: [{ tax: 33.3 }, { tax: 0.75 }],
      },
    },
    {
      title: 'Rounded on each line',
      inputs: {
        lines: [
          { item: 'Washer', price: 0.25 },
          { item: 'Nut', price: 0.25 },
          { item: 'Bolt', price: 0.25 },
        ],
        taxRate: 10,
      },
      outputs: { tax: 0.09, total: 0.84 },
    },
    {
      title: 'Rounded once per rate',
      inputs: {
        lines: [
          { item: 'Washer', price: 0.25 },
          { item: 'Nut', price: 0.25 },
          { item: 'Bolt', price: 0.25 },
        ],
        taxRate: 10,
        rounding: 'rate',
      },
      outputs: { tax: 0.08, total: 0.83 },
    },
    {
      title: 'Yen with tax included',
      inputs: {
        lines: [
          { item: 'Kettle', quantity: 3, price: 1980 },
          { item: 'Tea', quantity: 7, price: 333, rate: 8 },
        ],
        taxRate: 10,
        included: true,
        rounding: 'rate',
        currency: 'JPY',
      },
      outputs: { net: 7558, tax: 713, total: 8271 },
    },
  ],
  refusals: [
    {
      inputs: { lines: [{ price: 100 }, { price: -20 }], overall: 10 },
      message: 'credit lines',
    },
  ],
});

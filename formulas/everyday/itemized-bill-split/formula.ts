import { check, defineFormula, f, round, sum } from 'formulast';

/** Splits whole cents in proportion to weights, handing leftover cents to the largest remainders. */
function share(cents: number, weights: number[]) {
  const total = sum(weights);
  const exact = weights.map((w) => (cents * w) / total);
  const out = exact.map((x) => Math.floor(x));
  let left = cents - sum(out);
  const order = [...exact.keys()].sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]) || a - b);
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) out[order[i]]++;
  return out;
}

export default defineFormula({
  title: 'Itemized bill split',
  summary: 'Works out what each person owes from a receipt, sharing tax and tip in proportion.',
  about:
    'List the items on a restaurant or grocery receipt and who had each one. An item with several names is split equally among them, and an item with no names is split among everyone who appears on the receipt. Tax and tip are then spread in proportion to each person’s items. The tip is figured on the pre-tax subtotal unless you choose otherwise. Shares are rounded to the cent so they add up exactly to the total.',
  tags: [
    'split the bill',
    'itemized split',
    'receipt split',
    'who owes what',
    'restaurant bill',
    'check splitter',
    'shared items',
    'tip and tax',
    'how much does each person owe',
    'dinner bill',
  ],
  equation: 'tip = subtotal × tip %\nshare = own items + (tax + tip) × own items ÷ subtotal',
  inputs: {
    items: f.table({
      label: 'Items',
      min: 1,
      max: 100,
      help: 'Separate names with commas to share an item. Leave “For” empty to share it among everyone.',
      columns: {
        item: f.text({ label: 'Item', maxLength: 60, default: '' }),
        price: f.money({ label: 'Price', min: 0, max: 1e6 }),
        who: f.text({ label: 'For', maxLength: 400, default: '' }),
      },
    }),
    tax: f.money({ label: 'Tax on the receipt', min: 0, max: 1e6, default: 0 }),
    tipPercent: f.percent({ label: 'Tip', min: 0, max: 100, default: 18 }),
    tipOnTax: f.boolean({ label: 'Tip on the total after tax', default: false, advanced: true }),
  },
  outputs: {
    total: f.money({ label: 'Total to pay' }),
    subtotal: f.money({ label: 'Subtotal' }),
    tip: f.money({ label: 'Tip' }),
    people: f.integer({ label: 'People' }),
    shares: f.table({
      label: 'Each person’s share',
      columns: {
        name: f.text({ label: 'Person' }),
        items: f.money({ label: 'Items' }),
        tax: f.money({ label: 'Tax' }),
        tip: f.money({ label: 'Tip' }),
        owes: f.money({ label: 'Owes' }),
      },
    }),
  },
  compute: ({ items, tax, tipPercent, tipOnTax }) => {
    const cents = (x: number) => Math.round(round(x, 2) * 100);
    const index = new Map<string, number>();
    const names: string[] = [];
    const rows = items.map((r) => {
      const who = new Set<number>();
      for (const part of r.who.split(',')) {
        const n = part.trim();
        if (!n) continue;
        const k = n.toLowerCase();
        if (!index.has(k)) {
          check(names.length < 50, 'Split among 50 people at most.', 'items');
          index.set(k, names.length);
          names.push(n.slice(0, 60));
        }
        who.add(index.get(k)!);
      }
      return { c: cents(r.price), who: [...who] };
    });
    check(names.length > 0, 'Name at least one person in the “For” column.', 'items');
    const sub = sum(rows.map((r) => r.c));
    check(sub > 0, 'Enter a price above zero for at least one item.', 'items');
    const exact = names.map(() => 0);
    for (const r of rows) {
      const who = r.who.length ? r.who : names.map((_, i) => i);
      for (const i of who) exact[i] += r.c / who.length;
    }
    const own = share(sub, exact);
    const taxC = cents(tax);
    const tipC = Math.round(((tipOnTax ? sub + taxC : sub) * tipPercent) / 100);
    const taxes = share(taxC, own);
    const tips = share(tipC, own);
    return {
      total: (sub + taxC + tipC) / 100,
      subtotal: sub / 100,
      tip: tipC / 100,
      people: names.length,
      shares: names.map((name, i) => ({
        name,
        items: own[i] / 100,
        tax: taxes[i] / 100,
        tip: tips[i] / 100,
        owes: (own[i] + taxes[i] + tips[i]) / 100,
      })),
    };
  },
  examples: [
    {
      title: 'Dinner for three with a shared starter',
      inputs: {
        items: [
          { item: 'Nachos', price: 15 },
          { item: 'Burger', price: 18, who: 'Ana' },
          { item: 'Salmon', price: 26, who: 'Ben' },
          { item: 'Pasta', price: 21, who: 'Cleo' },
          { item: 'Wine', price: 20, who: 'Ben, Cleo' },
        ],
        tax: 8,
        tipPercent: 20,
      },
      outputs: {
        total: 128,
        subtotal: 100,
        tip: 20,
        shares: [
          { name: 'Ana', items: 23, tax: 1.84, tip: 4.6, owes: 29.44 },
          { name: 'Ben', items: 41, tax: 3.28, tip: 8.2, owes: 52.48 },
          { name: 'Cleo', items: 36, tax: 2.88, tip: 7.2, owes: 46.08 },
        ],
      },
    },
    {
      title: 'Tipping after tax',
      inputs: {
        items: [
          { item: 'Lunch', price: 30, who: 'Sam' },
          { item: 'Lunch', price: 10, who: 'Jo' },
        ],
        tax: 4,
        tipPercent: 25,
        tipOnTax: true,
      },
      outputs: { tip: 11, total: 55, shares: [{ owes: 41.25 }, { owes: 13.75 }] },
    },
    {
      title: 'An odd cent',
      inputs: { items: [{ item: 'Pizza', price: 10, who: 'A, B, C' }], tipPercent: 0 },
      outputs: { total: 10, shares: [{ owes: 3.34 }, { owes: 3.33 }, { owes: 3.33 }] },
    },
  ],
  refusals: [{ inputs: { items: [{ price: 10 }] }, message: 'at least one person' }],
});

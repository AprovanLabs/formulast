import { check, defineFormula, f } from 'formulast';
import { money, num, pct, text } from '../_shared/fields';

export default defineFormula({
  title: 'Price index',
  summary:
    'Computes Laspeyres, Paasche, and Fisher price indices for a basket of goods over two periods.',
  about:
    'A price index tracks the cost of a basket, with the base period set to 100. The Laspeyres index keeps base-period quantities and tends to overstate inflation, because shoppers move away from goods that got dearer. The Paasche index uses current quantities and tends to understate it. The Fisher index is their geometric mean. Leave current quantities blank if you only have a fixed basket. Contributions split the Laspeyres change among the goods.',
  tags: [
    'laspeyres index',
    'paasche index',
    'fisher ideal index',
    'cpi',
    'consumer price index',
    'basket of goods',
    'inflation rate',
    'how to calculate a price index',
  ],
  equation:
    'Laspeyres = Σ p₁q₀ ÷ Σ p₀q₀ × 100\nPaasche = Σ p₁q₁ ÷ Σ p₀q₁ × 100\nFisher = √(Laspeyres × Paasche)\ncontribution = (p₁ − p₀) q₀ ÷ Σ p₀q₀ × 100',
  sources: [
    {
      title: 'ILO and others, Consumer Price Index Manual: Concepts and Methods (2020)',
      url: 'https://www.ilo.org/publications/consumer-price-index-manual-concepts-and-methods-2020',
    },
  ],
  inputs: {
    basket: f.table({
      label: 'Basket',
      min: 1,
      max: 100,
      columns: {
        good: f.text({ label: 'Good', maxLength: 40, default: '' }),
        p0: f.money({ label: 'Base price', min: 0, max: 1e9 }),
        q0: f.number({ label: 'Base quantity', min: 0, max: 1e12 }),
        p1: f.money({ label: 'Current price', min: 0, max: 1e9 }),
        q1: f.optional(f.number({ label: 'Current quantity', min: 0, max: 1e12 })),
      },
    }),
  },
  outputs: {
    laspeyres: num('Laspeyres index', 2, 'Base period = 100.'),
    inflation: pct('Price change (Laspeyres)'),
    paasche: f.optional(num('Paasche index')),
    fisher: f.optional(num('Fisher index')),
    baseCost: money('Base basket at base prices'),
    currentCost: money('Base basket at current prices'),
    quantityIndex: f.optional(num('Laspeyres quantity index')),
    goods: f.table({
      label: 'By good',
      columns: {
        good: text('Good'),
        weight: pct('Base weight', 1),
        change: f.optional(pct('Price change', 1)),
        points: num('Contribution (points)'),
      },
    }),
  },
  compute: ({ basket }) => {
    let c00 = 0;
    let c10 = 0;
    let c01 = 0;
    let c11 = 0;
    const filled = basket.filter((r) => r.q1 !== null).length;
    check(
      filled === 0 || filled === basket.length,
      'Give a current quantity for every good, or leave them all blank.',
      'basket',
    );
    for (const r of basket) {
      c00 += r.p0 * r.q0;
      c10 += r.p1 * r.q0;
      c01 += r.p0 * (r.q1 ?? 0);
      c11 += r.p1 * (r.q1 ?? 0);
    }
    check(c00 > 0, 'The base basket must cost more than zero.', 'basket');
    check(
      !filled || c01 > 0,
      'The current basket must cost more than zero at base prices.',
      'basket',
    );
    const L = (c10 / c00) * 100;
    const P = filled ? (c11 / c01) * 100 : null;
    return {
      laspeyres: L,
      inflation: L - 100,
      paasche: P,
      fisher: P === null ? null : Math.sqrt(L * P),
      baseCost: c00,
      currentCost: c10,
      quantityIndex: filled ? (c01 / c00) * 100 : null,
      goods: basket.map((r, k) => ({
        good: r.good.trim() || `Good ${k + 1}`,
        weight: ((r.p0 * r.q0) / c00) * 100,
        change: r.p0 > 0 ? (r.p1 / r.p0 - 1) * 100 : null,
        points: (((r.p1 - r.p0) * r.q0) / c00) * 100,
      })),
    };
  },
  examples: [
    {
      title: 'A weekly grocery basket',
      inputs: {
        basket: [
          { good: 'Bread', p0: 2, q0: 10, p1: 3, q1: 8 },
          { good: 'Milk', p0: 4, q0: 5, p1: 4.4, q1: 6 },
          { good: 'Eggs', p0: 3, q0: 10, p1: 3.6, q1: 10 },
        ],
      },
      outputs: {
        baseCost: 70,
        currentCost: 88,
        laspeyres: 125.7143,
        paasche: 123.4286,
        fisher: 124.5662,
        quantityIndex: 100,
        goods: [{ points: 14.2857 }, { points: 2.8571 }, { points: 8.5714 }],
      },
      tolerance: 0.001,
    },
    {
      title: 'Fixed basket only',
      inputs: {
        basket: [
          { good: 'Rent', p0: 1000, q0: 1, p1: 1050 },
          { good: 'Fuel', p0: 50, q0: 5, p1: 60 },
        ],
      },
      outputs: { laspeyres: 108, inflation: 8, paasche: null },
    },
  ],
  refusals: [
    {
      inputs: {
        basket: [
          { p0: 1, q0: 1, p1: 2, q1: 1 },
          { p0: 1, q0: 1, p1: 2 },
        ],
      },
      message: 'every good',
    },
  ],
});

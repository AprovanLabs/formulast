import { check, defineFormula, f, sum } from 'formulast';

export default defineFormula({
  title: 'ABC inventory analysis',
  summary: 'Ranks stock items by annual usage value and sorts them into A, B, and C classes.',
  about:
    'ABC analysis applies the Pareto principle to inventory. A few A items account for most of the money moving through the warehouse and deserve close control, while the many C items can be managed loosely. Items are ranked by annual usage times unit cost. An item joins class A while the items above it total less than the A cutoff, and class B while they total less than the B cutoff, so the item that crosses a cutoff stays in the higher class. Ties keep the order entered, and items with no value go in C. Critical spare parts may deserve A treatment whatever they cost.',
  tags: [
    'abc analysis',
    'inventory classification',
    'pareto analysis',
    '80/20 rule',
    'sku ranking',
    'annual usage value',
    'inventory management',
  ],
  equation:
    'annual value = annual usage × unit cost\ncumulative share = running total of annual value ÷ total value',
  chart: {
    type: 'line',
    table: 'ranked',
    x: 'rank',
    y: ['cumulative'],
    title: 'Cumulative share of value',
  },
  inputs: {
    items: f.table({
      label: 'Items',
      min: 2,
      max: 300,
      columns: {
        item: f.text({ label: 'Item', maxLength: 60 }),
        usage: f.number({ label: 'Annual usage', min: 0, max: 1e9 }),
        cost: f.money({ label: 'Unit cost', min: 0, max: 1e8 }),
      },
    }),
    cutA: f.percent({
      label: 'Class A covers up to',
      min: 1,
      max: 99,
      default: 80,
      help: 'Cumulative share of value.',
    }),
    cutB: f.percent({ label: 'Classes A and B cover up to', min: 2, max: 100, default: 95 }),
  },
  outputs: {
    countA: f.integer({ label: 'Class A items' }),
    countB: f.integer({ label: 'Class B items' }),
    countC: f.integer({ label: 'Class C items' }),
    total: f.money({ label: 'Total annual value' }),
    classes: f.table({
      label: 'Classes',
      columns: {
        group: f.text({ label: 'Class' }),
        count: f.integer({ label: 'Items' }),
        itemShare: f.percent({ label: 'Share of items', decimals: 1 }),
        value: f.money({ label: 'Annual value' }),
        valueShare: f.percent({ label: 'Share of value', decimals: 1 }),
      },
    }),
    ranked: f.table({
      label: 'Ranked items',
      max: 300,
      columns: {
        rank: f.integer({ label: 'Rank' }),
        item: f.text({ label: 'Item' }),
        group: f.text({ label: 'Class' }),
        value: f.money({ label: 'Annual value' }),
        share: f.percent({ label: 'Share', decimals: 1 }),
        cumulative: f.percent({ label: 'Cumulative', decimals: 1 }),
      },
    }),
  },
  compute: ({ items, cutA, cutB }) => {
    check(cutB > cutA, 'The cutoff for B must be above the cutoff for A.', 'cutB');
    const list = items
      .map((it, k) => ({ item: it.item, value: it.usage * it.cost, k }))
      .sort((a, b) => b.value - a.value || a.k - b.k);
    const total = sum(list.map((x) => x.value));
    check(total > 0, 'At least one item needs usage and a cost above zero.', 'items');
    const tally: Record<string, { count: number; value: number }> = {
      A: { count: 0, value: 0 },
      B: { count: 0, value: 0 },
      C: { count: 0, value: 0 },
    };
    let run = 0;
    const ranked = list.map((x, k) => {
      const before = (100 * run) / total;
      const group =
        x.value === 0 ? 'C' : before < cutA - 1e-9 ? 'A' : before < cutB - 1e-9 ? 'B' : 'C';
      run += x.value;
      tally[group].count++;
      tally[group].value += x.value;
      return {
        rank: k + 1,
        item: x.item,
        group,
        value: x.value,
        share: (100 * x.value) / total,
        cumulative: Math.min(100, (100 * run) / total),
      };
    });
    return {
      countA: tally.A.count,
      countB: tally.B.count,
      countC: tally.C.count,
      total,
      classes: ['A', 'B', 'C'].map((group) => ({
        group,
        count: tally[group].count,
        itemShare: (100 * tally[group].count) / list.length,
        value: tally[group].value,
        valueShare: (100 * tally[group].value) / total,
      })),
      ranked,
    };
  },
  examples: [
    {
      title: 'Spare parts store',
      inputs: {
        items: [
          { item: 'Filter', usage: 1200, cost: 25 },
          { item: 'Pump', usage: 160, cost: 180 },
          { item: 'Valve', usage: 900, cost: 8 },
          { item: 'Gasket', usage: 5000, cost: 0.6 },
          { item: 'Motor', usage: 60, cost: 450 },
          { item: 'Belt', usage: 450, cost: 12 },
          { item: 'Sensor', usage: 200, cost: 30 },
          { item: 'Hose', usage: 800, cost: 5 },
          { item: 'Seal', usage: 4000, cost: 0.4 },
          { item: 'Bracket', usage: 700, cost: 3 },
        ],
      },
      outputs: {
        countA: 4,
        countB: 4,
        countC: 2,
        total: 115100,
        classes: [
          { valueShare: 80.79930495 },
          { valueShare: 15.98609904 },
          { valueShare: 3.214596003 },
        ],
      },
    },
    {
      title: 'Tighter cutoffs',
      inputs: {
        items: [
          { item: 'W', usage: 10, cost: 5 },
          { item: 'X', usage: 70, cost: 10 },
          { item: 'Y', usage: 20, cost: 10 },
          { item: 'Z', usage: 5, cost: 10 },
        ],
        cutA: 70,
        cutB: 90,
      },
      outputs: {
        countA: 1,
        countB: 1,
        countC: 2,
        total: 1000,
        ranked: [
          { item: 'X', group: 'A', cumulative: 70 },
          { item: 'Y', group: 'B', cumulative: 90 },
          { item: 'W', group: 'C' },
          { item: 'Z', group: 'C', cumulative: 100 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        items: [
          { item: 'a', usage: 1, cost: 1 },
          { item: 'b', usage: 1, cost: 1 },
        ],
        cutA: 90,
        cutB: 80,
      },
      message: 'cutoff',
    },
  ],
});

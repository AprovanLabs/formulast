import { check, defineFormula, f, mean, sum } from 'formulast';
import { BIG, out, value } from '../_shared/common';

export default defineFormula({
  title: 'Weighted average',
  summary: 'Averages values that count unequally, such as prices across different quantities.',
  about:
    'Each value contributes in proportion to its weight. Weights can be counts, shares, or percentages and don’t need to add up to anything in particular. The weighted median is the smallest value at which at least half the total weight has accumulated. The standard deviation treats the weights as describing the whole group.',
  tags: [
    'weighted mean',
    'weighted median',
    'average',
    'mean',
    'weights',
    'weighted standard deviation',
    'how to weight an average',
  ],
  equation: 'x̄w = Σ wᵢxᵢ ÷ Σ wᵢ\nσw = √(Σ wᵢ(xᵢ − x̄w)² ÷ Σ wᵢ)',
  inputs: {
    items: f.table({
      label: 'Values and weights',
      columns: {
        name: f.optional(f.text({ label: 'Name', maxLength: 60 })),
        value: value('Value'),
        weight: f.number({ label: 'Weight', min: 0, max: BIG }),
      },
      min: 1,
      max: 300,
    }),
  },
  outputs: {
    average: out('Weighted average'),
    plain: out('Unweighted average'),
    median: out('Weighted median'),
    sd: out('Weighted standard deviation'),
    totalWeight: out('Total weight'),
    breakdown: f.table({
      label: 'Breakdown',
      max: 300,
      columns: {
        name: f.text({ label: 'Name' }),
        share: f.percent({ label: 'Share of weight', decimals: 1 }),
        contribution: out('Contribution'),
      },
    }),
  },
  compute: ({ items }) => {
    const W = sum(items.map((r) => r.weight));
    check(W >= 1e-100, 'Give at least one item a weight above zero.', 'items');
    const average = sum(items.map((r) => (r.weight / W) * r.value));
    const sd = Math.sqrt(sum(items.map((r) => (r.weight / W) * (r.value - average) ** 2)));
    const sorted = items.filter((r) => r.weight > 0).sort((a, b) => a.value - b.value);
    let acc = 0;
    let median = sorted[sorted.length - 1].value;
    for (const r of sorted) {
      acc += r.weight / W;
      if (acc >= 0.5 - 1e-12) {
        median = r.value;
        break;
      }
    }
    return {
      average,
      plain: mean(items.map((r) => r.value)),
      median,
      sd,
      totalWeight: W,
      breakdown: items.map((r, i) => ({
        name: r.name?.trim() || `Item ${i + 1}`,
        share: (100 * r.weight) / W,
        contribution: (r.weight / W) * r.value,
      })),
    };
  },
  examples: [
    {
      title: 'Average price across three purchases',
      inputs: {
        items: [
          { name: 'January', value: 20, weight: 100 },
          { name: 'March', value: 25, weight: 50 },
          { name: 'June', value: 18, weight: 250 },
        ],
      },
      outputs: {
        average: 19.375,
        plain: 21,
        median: 18,
        sd: 2.287875652,
        totalWeight: 400,
        breakdown: [
          { share: 25, contribution: 5 },
          { share: 12.5 },
          { share: 62.5, contribution: 11.25 },
        ],
      },
    },
    {
      title: 'An item with zero weight',
      inputs: {
        items: [
          { name: null, value: 10, weight: 1 },
          { name: null, value: 30, weight: 3 },
          { name: null, value: 1000, weight: 0 },
        ],
      },
      outputs: { average: 25, median: 30 },
    },
  ],
  refusals: [{ inputs: { items: [{ name: null, value: 1, weight: 0 }] }, message: 'above zero' }],
});

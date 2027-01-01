import { check, defineFormula, f } from 'formulast';

const tariff = [
  { from: 0, rate: 120 },
  { from: 500, rate: 95 },
  { from: 1000, rate: 80 },
  { from: 2000, rate: 68 },
  { from: 5000, rate: 55 },
  { from: 10000, rate: 45 },
];

const TWO = [
  { from: 0, rate: 100 },
  { from: 500, rate: 80 },
];

export default defineFormula({
  title: 'Freight rate break',
  summary:
    'Checks whether billing a shipment at the next weight break costs less than billing its actual weight.',
  about:
    'Freight tariffs charge a lower rate per 100 pounds, or per kilogram, as shipments get heavier. Just below a break it is cheaper to pay for the full break weight at the lower rate. The difference is called deficit weight, and most carriers apply it automatically. This applies your discount and the minimum charge to the actual weight and to every higher break, then picks the cheapest. A higher break is used only when it lowers the final charge. It also shows the weight above which a higher break wins. The sample tariff is made up, so enter the rates from your own.',
  tags: [
    'rate break',
    'weight break',
    'deficit weight',
    'bumping',
    'ltl pricing',
    'cwt',
    'freight tariff',
    'as weight',
  ],
  equation:
    'charge = max(minimum, billed weight ÷ rate unit × rate × (1 − discount))\nbilled weight = whichever of the actual weight or a higher break is cheapest\na higher break pays off above its charge ÷ cost per unit of weight at the current rate',
  inputs: {
    per: f.choice({
      label: 'Rates are quoted',
      default: 'cwt',
      options: { cwt: 'Per 100 lb (cwt)', lb: 'Per lb', kg: 'Per kg', ckg: 'Per 100 kg' },
    }),
    weight: f.number({
      label: 'Shipment weight',
      min: 0.1,
      max: 1e7,
      unit: 'lb',
      follows: { per: { kg: { unit: 'kg' }, ckg: { unit: 'kg' } } },
    }),
    rates: f.table({
      label: 'Tariff',
      help: 'Each row gives the weight where a rate starts.',
      min: 1,
      max: 30,
      columns: {
        from: f.number({
          label: 'From weight',
          min: 0,
          max: 1e7,
          unit: 'lb',
          follows: { per: { kg: { unit: 'kg' }, ckg: { unit: 'kg' } } },
        }),
        rate: f.money({ label: 'Rate', min: 0, max: 1e6 }),
      },
    }),
    discount: f.percent({ label: 'Discount', min: 0, max: 99, default: 0 }),
    minimum: f.money({ label: 'Minimum charge', min: 0, max: 1e7, default: 0 }),
  },
  outputs: {
    charge: f.money({ label: 'Freight charge' }),
    billed: f.number({
      label: 'Billed weight',
      unit: 'lb',
      decimals: 1,
      follows: { per: { kg: { unit: 'kg' }, ckg: { unit: 'kg' } } },
    }),
    deficit: f.number({
      label: 'Deficit weight',
      unit: 'lb',
      decimals: 1,
      follows: { per: { kg: { unit: 'kg' }, ckg: { unit: 'kg' } } },
    }),
    applied: f.money({ label: 'Rate applied before discount' }),
    saving: f.money({ label: 'Saved by using a higher break' }),
    note: f.text({ label: 'Outcome' }),
    crossover: f.optional(
      f.number({
        label: 'A higher break pays off above',
        unit: 'lb',
        decimals: 1,
        follows: { per: { kg: { unit: 'kg' }, ckg: { unit: 'kg' } } },
      }),
    ),
    options: f.table({
      label: 'Options compared',
      columns: {
        weight: f.number({ label: 'Billed weight', decimals: 1 }),
        rate: f.money({ label: 'Rate' }),
        cost: f.money({ label: 'Charge' }),
      },
    }),
  },
  compute: ({ weight, per, rates, discount, minimum }) => {
    const t = [...rates].sort((a, b) => a.from - b.from);
    check(
      t.every((r, k) => k === 0 || r.from > t[k - 1].from),
      'Two rows of the tariff start at the same weight.',
      'rates',
    );
    check(
      weight >= t[0].from,
      'The shipment is lighter than the first row of the tariff. Add a row that starts lower.',
      'weight',
    );
    const unit = per === 'cwt' || per === 'ckg' ? 100 : 1;
    const cost = (w: number, r: number) => (w / unit) * r * (1 - discount / 100);
    let k = 0;
    while (k + 1 < t.length && t[k + 1].from <= weight) k++;
    const options = t.slice(k).map((r, j) => ({
      weight: j ? r.from : weight,
      rate: r.rate,
      cost: Math.max(minimum, cost(j ? r.from : weight, r.rate)),
    }));
    let best = options[0];
    for (const o of options) if (o.cost < best.cost - 1e-9) best = o;
    const charge = best.cost;
    const floored = minimum > cost(best.weight, best.rate);
    const next = t[k + 1];
    const each = cost(1, t[k].rate);
    const cross = next && each > 0 ? Math.min(...options.slice(1).map((o) => o.cost)) / each : null;
    return {
      charge,
      billed: best.weight,
      deficit: best.weight - weight,
      applied: best.rate,
      saving: options[0].cost - charge,
      note: floored
        ? 'The minimum charge applies.'
        : best.weight > weight
          ? 'Billing at a higher weight break is cheaper.'
          : 'Billing the actual weight is cheapest.',
      crossover: cross !== null && cross < next.from - 1e-9 && cross >= t[k].from ? cross : null,
      options,
    };
  },
  examples: [
    {
      title: 'Just under the 1,000 lb break',
      inputs: { weight: 850, rates: tariff },
      outputs: {
        charge: 800,
        billed: 1000,
        deficit: 150,
        saving: 7.5,
        applied: 80,
        crossover: 842.1052632,
      },
    },
    {
      title: 'With a discount',
      inputs: { weight: 1800, rates: tariff, discount: 60, minimum: 150 },
      outputs: { charge: 544, billed: 2000, deficit: 200, saving: 32 },
    },
    {
      title: 'Minimum charge',
      inputs: { weight: 200, rates: tariff, discount: 70, minimum: 125 },
      outputs: { charge: 125, billed: 200, saving: 0 },
    },
    {
      title: 'Minimum charge covers every option',
      inputs: { weight: 450, rates: TWO, minimum: 500 },
      outputs: { charge: 500, billed: 450, deficit: 0, saving: 0, crossover: null },
    },
    {
      title: 'Minimum charge delays the crossover',
      inputs: { weight: 480, rates: TWO, minimum: 450 },
      outputs: { charge: 450, billed: 500, deficit: 20, saving: 30, crossover: 450 },
    },
    {
      title: 'Air freight per kilogram',
      inputs: {
        weight: 90,
        per: 'kg',
        rates: [
          { from: 0, rate: 4.2 },
          { from: 45, rate: 3.5 },
          { from: 100, rate: 3 },
          { from: 300, rate: 2.6 },
        ],
      },
      outputs: { charge: 300, billed: 100, deficit: 10, saving: 15 },
    },
  ],
  refusals: [{ inputs: { weight: 10, rates: [{ from: 100, rate: 50 }] }, message: 'lighter' }],
});

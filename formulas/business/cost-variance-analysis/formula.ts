import { check, defineFormula, f, formatNumber, sum } from 'formulast';
import { money, pct } from '../_shared/fields';

const QTY = 1e9;
const PRICE = 1e7;
const forMaterials = { scope: ['both', 'materials'] };
const forLabor = { scope: ['both', 'labor'] };

const qty = (label: string, when: typeof forMaterials, help?: string, unit?: string) =>
  f.optional(f.number({ label, help, unit, min: 0, max: QTY, when }));
const price = (label: string, when: typeof forMaterials, help?: string) =>
  f.optional(f.money({ label, help, min: 0, max: PRICE, when }));

function need(v: number | null, field: string, what: string): number {
  check(v !== null, `Enter the ${what}.`, field);
  return v;
}

const verdict = (v: number) => (v > 0 ? 'Unfavorable' : v < 0 ? 'Favorable' : 'On standard');
const said = (v: number) =>
  v === 0
    ? 'on standard'
    : `$${formatNumber(Math.abs(v), { decimals: 2 })} ${v > 0 ? 'unfavorable' : 'favorable'}`;

export default defineFormula({
  title: 'Cost variance analysis',
  summary: 'Splits the gap between actual and standard cost into price and quantity variances.',
  about:
    'Standard costing sets what each unit of output should take in materials and labor. After production, the gap between actual cost and the standard cost allowed for the units really made is split in two. The price (or labor rate) variance comes from paying a different price, and the quantity (or labor efficiency) variance comes from using a different amount. Positive variances are unfavorable, meaning costs ran over standard, and negative ones are favorable. The price variance is based on the quantity used, so this fits best when purchases and usage match. Overhead variances are outside its scope.',
  tags: [
    'variance analysis',
    'standard costing',
    'material price variance',
    'material usage variance',
    'labor rate variance',
    'labor efficiency variance',
    'favorable variance',
    'managerial accounting',
    'how to calculate variances',
  ],
  equation:
    'standard quantity = units produced × standard quantity per unit\nprice or rate variance = (actual price − standard price) × actual quantity\nquantity or efficiency variance = (actual quantity − standard quantity) × standard price\ntotal variance = actual cost − standard cost\npositive = unfavorable, negative = favorable',
  sources: [
    {
      title: 'OpenStax, Principles of Accounting, Volume 2, 8.2: Materials variances',
      url: 'https://openstax.org/books/principles-managerial-accounting/pages/8-2-compute-and-evaluate-materials-variances',
    },
    {
      title: 'OpenStax, Principles of Accounting, Volume 2, 8.3: Labor variances',
      url: 'https://openstax.org/books/principles-managerial-accounting/pages/8-3-compute-and-evaluate-labor-variances',
    },
  ],
  inputs: {
    scope: f.choice({
      label: 'Costs to analyze',
      options: { both: 'Materials and labor', materials: 'Materials only', labor: 'Labor only' },
      default: 'both',
    }),
    produced: f.number({ label: 'Units produced', min: 0.001, max: QTY }),
    materialQty: qty(
      'Standard material per unit',
      forMaterials,
      'In any unit, such as kg or liters.',
    ),
    materialPrice: price('Standard material price', forMaterials, 'Per unit of material.'),
    materialUsed: qty('Actual material used', forMaterials, 'Total for all units produced.'),
    materialPaid: price('Actual material price', forMaterials, 'Per unit of material.'),
    laborHours: qty('Standard hours per unit', forLabor, undefined, 'h'),
    laborRate: price('Standard hourly rate', forLabor),
    hoursWorked: qty('Actual hours worked', forLabor, 'Total for all units produced.', 'h'),
    ratePaid: price('Actual hourly rate', forLabor),
  },
  outputs: {
    total: money('Total variance', 'Positive is unfavorable, negative is favorable.'),
    reading: f.text({ label: 'Reading' }),
    priceVariance: f.optional(money('Materials price variance')),
    quantityVariance: f.optional(money('Materials quantity variance')),
    rateVariance: f.optional(money('Labor rate variance')),
    efficiencyVariance: f.optional(money('Labor efficiency variance')),
    standardCost: money('Standard cost allowed'),
    actualCost: money('Actual cost'),
    share: pct('Variance as share of standard cost'),
    breakdown: f.table({
      label: 'Variances',
      columns: {
        name: f.text({ label: 'Variance' }),
        amount: money('Amount'),
        effect: f.text({ label: 'Effect' }),
      },
    }),
  },
  compute: (i) => {
    const rows: { name: string; amount: number; effect: string }[] = [];
    let standardCost = 0;
    let actualCost = 0;
    const analyze = (
      [sq, sp, aq, ap]: number[],
      [priceName, qtyName]: string[],
    ): [number, number] => {
      const allowed = i.produced * sq;
      const actual = aq * ap;
      const standard = allowed * sp;
      const dust = (actual + standard) * 1e-12;
      const clean = (v: number) => (Math.abs(v) <= dust ? 0 : v);
      const p = clean((ap - sp) * aq);
      const q = clean((aq - allowed) * sp);
      standardCost += standard;
      actualCost += actual;
      rows.push({ name: priceName, amount: p, effect: verdict(p) });
      rows.push({ name: qtyName, amount: q, effect: verdict(q) });
      return [p, q];
    };
    const m =
      i.scope === 'labor'
        ? null
        : analyze(
            [
              need(i.materialQty, 'materialQty', 'standard material per unit'),
              need(i.materialPrice, 'materialPrice', 'standard material price'),
              need(i.materialUsed, 'materialUsed', 'actual material used'),
              need(i.materialPaid, 'materialPaid', 'actual material price'),
            ],
            ['Materials price', 'Materials quantity'],
          );
    const l =
      i.scope === 'materials'
        ? null
        : analyze(
            [
              need(i.laborHours, 'laborHours', 'standard hours per unit'),
              need(i.laborRate, 'laborRate', 'standard hourly rate'),
              need(i.hoursWorked, 'hoursWorked', 'actual hours worked'),
              need(i.ratePaid, 'ratePaid', 'actual hourly rate'),
            ],
            ['Labor rate', 'Labor efficiency'],
          );
    check(standardCost > 0, 'The standard cost must be above zero. Check the standard inputs.');
    const total = sum(rows.map((r) => r.amount));
    const parts: string[] = [];
    if (m) parts.push(`Materials: ${said(m[0] + m[1])}.`);
    if (l) parts.push(`Labor: ${said(l[0] + l[1])}.`);
    return {
      total,
      reading: `Overall: ${said(total)}. ${parts.length > 1 ? parts.join(' ') : ''}`.trim(),
      priceVariance: m ? m[0] : null,
      quantityVariance: m ? m[1] : null,
      rateVariance: l ? l[0] : null,
      efficiencyVariance: l ? l[1] : null,
      standardCost,
      actualCost,
      share: (total / standardCost) * 100,
      breakdown: rows,
    };
  },
  examples: [
    {
      title: 'Shampoo production (OpenStax)',
      inputs: {
        scope: 'both',
        produced: 11000,
        materialQty: 8,
        materialPrice: 0.85,
        materialUsed: 89000,
        materialPaid: 0.84,
        laborHours: 1.5,
        laborRate: 35,
        hoursWorked: 16000,
        ratePaid: 35.35,
      },
      outputs: {
        total: -11940,
        reading:
          'Overall: $11,940.00 favorable. Materials: $40.00 favorable. Labor: $11,900.00 favorable.',
        priceVariance: -890,
        quantityVariance: 850,
        rateVariance: 5600,
        efficiencyVariance: -17500,
        standardCost: 652300,
        actualCost: 640360,
        share: -1.83044611,
      },
    },
    {
      title: 'Materials for one box (OpenStax)',
      inputs: {
        scope: 'materials',
        produced: 1,
        materialQty: 0.25,
        materialPrice: 7,
        materialUsed: 0.5,
        materialPaid: 9,
      },
      outputs: {
        total: 2.75,
        reading: 'Overall: $2.75 unfavorable.',
        priceVariance: 1,
        quantityVariance: 1.75,
        rateVariance: null,
      },
    },
    {
      title: 'Labor for one box (OpenStax)',
      inputs: {
        scope: 'labor',
        produced: 1,
        laborHours: 0.1,
        laborRate: 8,
        hoursWorked: 0.2,
        ratePaid: 9.5,
      },
      outputs: {
        total: 1.1,
        rateVariance: 0.3,
        efficiencyVariance: 0.8,
        priceVariance: null,
        standardCost: 0.8,
        actualCost: 1.9,
      },
    },
    {
      title: 'Exactly on standard',
      inputs: {
        scope: 'labor',
        produced: 200,
        laborHours: 0.5,
        laborRate: 24,
        hoursWorked: 100,
        ratePaid: 24,
      },
      outputs: { total: 0, reading: 'Overall: on standard.', share: 0 },
    },
  ],
  refusals: [
    {
      inputs: { produced: 10, materialQty: 2, materialPrice: 5, materialUsed: 20, materialPaid: 5 },
      message: 'standard hours per unit',
    },
    {
      inputs: {
        scope: 'materials',
        produced: 10,
        materialQty: 0,
        materialPrice: 5,
        materialUsed: 20,
        materialPaid: 5,
      },
      message: 'above zero',
    },
  ],
});

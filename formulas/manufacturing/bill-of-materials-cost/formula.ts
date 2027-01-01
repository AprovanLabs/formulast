import { defineFormula, f, sum } from 'formulast';
import { cash, extra, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Bill of materials cost',
  summary:
    'Rolls up component, scrap, labor, and overhead costs into the cost of one finished unit.',
  about:
    'List every component that goes into one finished unit, flattening subassemblies into their parts. Scrap is the share of purchased material that is lost, so the quantity bought is the net quantity divided by the usable share. Labor and machine time are charged per unit, and setup cost is spread over the batch. Overhead is added as a percentage of direct cost. The suggested price leaves the margin you ask for. Use consistent units for each line’s quantity and price.',
  tags: [
    'bill of materials',
    'bom cost',
    'cost rollup',
    'manufacturing cost',
    'product costing',
    'unit cost',
    'scrap allowance',
    'should cost',
  ],
  equation:
    'gross quantity = net quantity ÷ (1 − scrap)\nmaterial = Σ gross quantity × unit price\nconversion = minutes ÷ 60 × hourly rate + setup ÷ batch size\nunit cost = (material + conversion) × (1 + overhead)\nprice = unit cost ÷ (1 − margin)',
  inputs: {
    parts: f.table({
      label: 'Components per unit',
      min: 1,
      max: 200,
      columns: {
        part: f.text({ label: 'Component', maxLength: 60 }),
        qty: f.number({ label: 'Quantity', min: 0, max: 1e7 }),
        cost: f.number({ label: 'Unit price', min: 0, max: 1e8, step: 0.01 }),
        scrap: f.percent({ label: 'Scrap', min: 0, max: 95, default: 0 }),
      },
    }),
    batch: f.integer({ label: 'Batch size', min: 1, max: 1e9, default: 100 }),
    minutes: f.number({ label: 'Labor time per unit', unit: 'min', min: 0, max: 1e6, default: 0 }),
    wage: extra('Labor or work-center rate per hour'),
    setup: extra('Setup cost per batch'),
    overhead: f.percent({ label: 'Overhead on direct cost', min: 0, max: 1000, default: 0 }),
    margin: f.optional(
      f.percent({
        label: 'Target margin',
        min: 0,
        max: 95,
        help: 'Optional. Adds a selling price.',
      }),
    ),
  },
  outputs: {
    unitCost: cash('Cost per unit'),
    material: cash('Material per unit'),
    scrapCost: cash('Of which scrap'),
    labor: cash('Labor and setup per unit'),
    overheadCost: cash('Overhead per unit'),
    batchCost: cash('Cost of the batch'),
    price: f.optional(cash('Selling price at target margin')),
    lines: f.table({
      label: 'Components',
      columns: {
        part: f.text({ label: 'Component' }),
        gross: f.number({ label: 'Gross qty per unit', decimals: 3 }),
        buy: f.number({ label: 'Qty for batch', decimals: 2 }),
        each: cash('Cost per unit'),
        share: pct('Share of material'),
      },
    }),
  },
  compute: ({ parts, batch, minutes, wage, setup, overhead, margin }) => {
    const rows = parts.map((p) => {
      const gross = p.qty / (1 - p.scrap / 100);
      return { part: p.part, gross, each: gross * p.cost, net: p.qty * p.cost };
    });
    const material = sum(rows.map((r) => r.each));
    const labor = (minutes / 60) * wage + setup / batch;
    const overheadCost = ((material + labor) * overhead) / 100;
    const unitCost = material + labor + overheadCost;
    return {
      unitCost,
      material,
      scrapCost: Math.max(0, material - sum(rows.map((r) => r.net))),
      labor,
      overheadCost,
      batchCost: unitCost * batch,
      price: margin === null ? null : unitCost / (1 - margin / 100),
      lines: rows.map((r) => ({
        part: r.part,
        gross: r.gross,
        buy: r.gross * batch,
        each: r.each,
        share: material ? (100 * r.each) / material : 0,
      })),
    };
  },
  examples: [
    {
      title: 'Small electronic assembly',
      inputs: {
        parts: [
          { part: 'Circuit board', qty: 1, cost: 4.5, scrap: 2 },
          { part: 'Connector', qty: 4, cost: 0.35, scrap: 5 },
          { part: 'Enclosure half', qty: 2, cost: 1.2 },
          { part: 'Cable (m)', qty: 0.5, cost: 6, scrap: 10 },
        ],
        batch: 500,
        minutes: 6,
        wage: 30,
        setup: 150,
        overhead: 25,
        margin: 40,
      },
      outputs: {
        unitCost: 18.87356785,
        material: 11.79885428,
        scrapCost: 0.4988542786,
        labor: 3.3,
        overheadCost: 3.77471357,
        batchCost: 9436.783924,
        price: 31.45594641,
      },
    },
    {
      title: 'Materials only',
      inputs: {
        parts: [
          { part: 'Panel', qty: 2, cost: 10 },
          { part: 'Trim', qty: 1, cost: 5, scrap: 20 },
        ],
      },
      outputs: {
        unitCost: 26.25,
        scrapCost: 1.25,
        batchCost: 2625,
        lines: [{ buy: 200 }, { buy: 125 }],
      },
    },
  ],
});

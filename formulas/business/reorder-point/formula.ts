import { defineFormula, f } from 'formulast';
import { num, up } from '../_shared/fields';

/** Inverse standard normal CDF, after P. J. Acklam. */
function probit(p: number): number {
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const poly = (k: number[], x: number) => k.reduce((s, v) => s * x + v, 0);
  if (p > 0.97575) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -poly(c, q) / (poly(d, q) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return (poly(a, r) * q) / (poly(b, r) * r + 1);
}

export default defineFormula({
  title: 'Reorder point',
  summary:
    'Finds the stock level that should trigger a new order, with a buffer for uncertain demand.',
  about:
    'The reorder point covers expected demand while a new order is on its way, plus safety stock for busier days or late deliveries. Safety stock is sized so that a chosen share of replenishment cycles ends without a stockout. Demand and lead time are assumed independent and roughly normal. Leave the standard deviations at zero for a simple reorder point with no buffer.',
  tags: [
    'reorder point',
    'rop',
    'safety stock',
    'inventory',
    'service level',
    'lead time',
    'supply chain',
    'replenishment',
    'when should i reorder',
  ],
  equation:
    'reorder point = daily demand × lead time + safety stock\nsafety stock = z × √(lead time × σd² + daily demand² × σL²)\nz = normal quantile of the service level',
  sources: [
    {
      title:
        'Sunil Chopra and Peter Meindl, Supply Chain Management: Strategy, Planning, and Operation',
    },
  ],
  inputs: {
    demand: f.number({ label: 'Average daily demand', unit: 'units/day', min: 0.01, max: 1e9 }),
    lead: f.number({ label: 'Average lead time', unit: 'days', min: 0.1, max: 1000 }),
    demandSd: f.number({
      label: 'Std. deviation of daily demand',
      unit: 'units/day',
      min: 0,
      max: 1e9,
      default: 0,
    }),
    leadSd: f.number({
      label: 'Std. deviation of lead time',
      unit: 'days',
      min: 0,
      max: 1000,
      default: 0,
    }),
    service: f.percent({ label: 'Service level', min: 50, max: 99.99, default: 95, step: 0.5 }),
  },
  outputs: {
    point: f.integer({ label: 'Reorder point', unit: 'units' }),
    safety: num('Safety stock', 1, 'units'),
    leadDemand: num('Demand during lead time', 1, 'units'),
    z: num('z-score', 3),
    cover: num('Safety stock cover', 1, 'days'),
    levels: f.table({
      label: 'Other service levels',
      columns: {
        level: f.percent({ label: 'Service level', decimals: 1 }),
        buffer: num('Safety stock', 1, 'units'),
        trigger: f.integer({ label: 'Reorder point' }),
      },
    }),
  },
  compute: ({ demand, lead, demandSd, leadSd, service }) => {
    const sd = Math.sqrt(lead * demandSd ** 2 + demand ** 2 * leadSd ** 2);
    const leadDemand = demand * lead;
    const z = probit(service / 100);
    const safety = z * sd;
    return {
      point: up(leadDemand + safety),
      safety,
      leadDemand,
      z,
      cover: safety / demand,
      levels: [80, 90, 95, 97.5, 99, 99.9].map((level) => {
        const buffer = probit(level / 100) * sd;
        return { level, buffer, trigger: up(leadDemand + buffer) };
      }),
    };
  },
  examples: [
    {
      title: 'Warehouse item',
      inputs: { demand: 40, lead: 9, demandSd: 10, leadSd: 1, service: 95 },
      outputs: {
        point: 443,
        safety: 82.24268135,
        leadDemand: 360,
        z: 1.644853627,
        cover: 2.056067034,
      },
      tolerance: 1e-5,
    },
    {
      title: 'No variability',
      inputs: { demand: 25, lead: 6, demandSd: 0, leadSd: 0 },
      outputs: { point: 150, safety: 0 },
    },
    {
      title: '99% service',
      inputs: { demand: 100, lead: 16, demandSd: 20, service: 99, leadSd: 0 },
      outputs: {
        point: 1787,
        safety: 186.1078299,
        leadDemand: 1600,
        z: 2.326347874,
        cover: 1.861078299,
      },
      tolerance: 1e-5,
    },
  ],
});

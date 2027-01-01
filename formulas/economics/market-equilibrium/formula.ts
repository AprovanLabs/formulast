import { defineFormula, f, steps } from 'formulast';
import { money, num, OPENSTAX } from '../_shared/fields';
import {
  CURVES,
  consumerSurplus,
  curves,
  demandAt,
  demandPrice,
  market,
  producerSurplus,
  supplyAt,
  supplyPrice,
} from '../_shared/market';

export default defineFormula({
  title: 'Market equilibrium',
  summary:
    'Finds the price and quantity where linear supply and demand meet, with consumer and producer surplus.',
  about:
    'Enter straight-line demand and supply curves written as quantity in terms of price. If your curves give price in terms of quantity, such as P = 50 − 0.5Q, rearrange them first (here Q = 100 − 2P). Consumer surplus is what buyers would have paid above the price, and producer surplus is what sellers receive above their minimum. When supply is positive at a price of zero, those units count as costing nothing, so producer surplus is a trapezoid. Add a trial price to see the shortage or surplus it would cause.',
  tags: [
    'equilibrium price',
    'supply and demand',
    'consumer surplus',
    'producer surplus',
    'market clearing price',
    'shortage',
    'excess supply',
    'where do supply and demand meet',
  ],
  equation: `${CURVES}\nconsumer surplus = ½ × Q* × (a/b − P*)\nproducer surplus = P* × Q* − area under supply`,
  sources: [OPENSTAX],
  inputs: {
    ...curves,
    trial: f.optional(
      f.money({
        label: 'Trial price',
        help: 'Optional. Shows the gap between supply and demand at this price.',
        min: 0,
        max: 1e12,
      }),
    ),
  },
  outputs: {
    price: money('Equilibrium price'),
    quantity: num('Equilibrium quantity'),
    consumer: money('Consumer surplus'),
    producer: money('Producer surplus'),
    total: money('Total surplus'),
    revenue: money('Total spending'),
    demandElasticity: num('Demand elasticity at equilibrium'),
    supplyElasticity: num('Supply elasticity at equilibrium'),
    choke: money('Price at which demand reaches zero'),
    demanded: f.optional(num('Quantity demanded at trial price')),
    supplied: f.optional(num('Quantity supplied at trial price')),
    gap: f.optional(num('Excess supply at trial price', 2, 'Negative values are a shortage.')),
    schedule: f.table({
      label: 'Schedule',
      columns: {
        q: num('Quantity'),
        demand: money('Demand price'),
        supply: f.optional(money('Supply price')),
      },
    }),
  },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'q',
    y: ['demand', 'supply'],
    title: 'Supply and demand',
  },
  compute: (i) => {
    const m = market(i);
    const consumer = consumerSurplus(m, m.quantity, m.price);
    const producer = producerSurplus(m, m.quantity, m.price);
    const end = Math.min(m.a, 2 * m.quantity);
    const qs = [
      ...new Set([...steps(0, end, 11), m.quantity, ...(m.c > 0 && m.c < end ? [m.c] : [])]),
    ].sort((x, y) => x - y);
    const demanded = i.trial === null ? null : demandAt(m, i.trial);
    const supplied = i.trial === null ? null : supplyAt(m, i.trial);
    return {
      price: m.price,
      quantity: m.quantity,
      consumer,
      producer,
      total: consumer + producer,
      revenue: m.price * m.quantity,
      demandElasticity: (-m.b * m.price) / m.quantity,
      supplyElasticity: (m.d * m.price) / m.quantity,
      choke: m.a / m.b,
      demanded,
      supplied,
      gap: demanded === null ? null : supplied! - demanded,
      schedule: qs.map((q) => ({
        q,
        demand: Math.max(0, demandPrice(m, q)),
        supply: q < m.c ? null : supplyPrice(m, q),
      })),
    };
  },
  examples: [
    {
      title: 'Qd = 100 − 2P, Qs = 20 + 2P',
      inputs: {
        demandIntercept: 100,
        demandSlope: 2,
        supplyIntercept: 20,
        supplySlope: 2,
        trial: 15,
      },
      outputs: {
        price: 20,
        quantity: 60,
        consumer: 900,
        producer: 800,
        total: 1700,
        choke: 50,
        demanded: 70,
        supplied: 50,
        gap: -20,
      },
    },
    {
      title: 'Supply starts above zero price',
      inputs: { demandIntercept: 120, demandSlope: 4, supplyIntercept: -30, supplySlope: 6 },
      outputs: {
        price: 15,
        quantity: 60,
        consumer: 450,
        producer: 300,
        demandElasticity: -1,
        supplyElasticity: 1.5,
        revenue: 900,
        gap: null,
      },
    },
    {
      title: 'Trial price above the choke price',
      inputs: {
        demandIntercept: 50,
        demandSlope: 5,
        supplyIntercept: 0,
        supplySlope: 5,
        trial: 12,
      },
      outputs: { price: 5, quantity: 25, demanded: 0, supplied: 60, gap: 60 },
    },
  ],
  refusals: [
    {
      inputs: { demandIntercept: 50, demandSlope: 5, supplyIntercept: 60, supplySlope: 5 },
      message: 'no positive clearing price',
    },
    {
      inputs: { demandIntercept: 50, demandSlope: 5, supplyIntercept: -100, supplySlope: 5 },
      message: 'nothing trades',
    },
  ],
});

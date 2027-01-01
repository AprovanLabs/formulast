import { defineFormula, f, steps } from 'formulast';
import { money, num, OPENSTAX, text } from '../_shared/fields';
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
  totalSurplus,
} from '../_shared/market';

export default defineFormula({
  title: 'Price ceiling and floor',
  summary: 'Works out the shortage or surplus and the welfare loss caused by a legal price limit.',
  about:
    'A price ceiling binds only below the equilibrium price and leaves buyers wanting more than sellers offer. A price floor binds only above it and leaves unsold goods. Trade falls to the smaller of the two quantities. Surplus figures assume efficient rationing: the buyers who value the good most get it, and the cheapest sellers supply it. Under a floor, unsold output is assumed not to be produced or bought by the government. Real rationing is usually less efficient, so losses can be larger.',
  tags: [
    'price ceiling',
    'price floor',
    'price control',
    'rent control',
    'shortage',
    'excess supply',
    'deadweight loss',
    'consumer surplus',
    'is the price ceiling binding',
  ],
  equation: `${CURVES}\nQ traded = min(Qd, Qs) at the controlled price\nshortage = Qd − Qs; surplus = Qs − Qd\ndeadweight loss = total surplus at Q* − total surplus at Q traded`,
  sources: [OPENSTAX],
  inputs: {
    ...curves,
    control: f.choice({
      label: 'Control',
      default: 'ceiling',
      options: { ceiling: 'Price ceiling (maximum)', floor: 'Price floor (minimum)' },
    }),
    limit: f.money({ label: 'Controlled price', min: 0, max: 1e12 }),
  },
  outputs: {
    shortage: f.optional(num('Shortage')),
    excess: f.optional(num('Excess supply')),
    status: text('Effect'),
    price: money('Market price'),
    traded: num('Quantity traded'),
    demanded: num('Quantity demanded'),
    supplied: num('Quantity supplied'),
    oldPrice: money('Equilibrium price'),
    oldQuantity: num('Equilibrium quantity'),
    consumer: money('Consumer surplus'),
    producer: money('Producer surplus'),
    consumerChange: money('Change in consumer surplus'),
    producerChange: money('Change in producer surplus'),
    loss: money('Deadweight loss'),
    schedule: f.table({
      label: 'Schedule',
      columns: {
        q: num('Quantity'),
        demand: f.optional(money('Demand')),
        supply: f.optional(money('Supply')),
        cap: money('Controlled price'),
      },
    }),
  },
  headline: { control: { ceiling: 'shortage', floor: 'excess' } },
  chart: {
    type: 'line',
    table: 'schedule',
    x: 'q',
    y: ['demand', 'supply', 'cap'],
    title: 'Market with the price control',
  },
  compute: (i) => {
    const m = market(i);
    const ceiling = i.control === 'ceiling';
    const binds = ceiling ? i.limit < m.price : i.limit > m.price;
    const price = binds ? i.limit : m.price;
    const demanded = binds ? demandAt(m, price) : m.quantity;
    const supplied = binds ? supplyAt(m, price) : m.quantity;
    const traded = Math.min(demanded, supplied);
    const consumer = consumerSurplus(m, traded, price);
    const producer = producerSurplus(m, traded, price);
    const end = Math.max(1.5 * m.quantity, Math.min(Math.max(demanded, supplied), 4 * m.quantity));
    const pos = (v: number) => (v < 0 ? null : v);
    const qs = [...new Set([...steps(0, end, 11), m.quantity, traded])].sort((x, y) => x - y);
    return {
      shortage: ceiling ? demanded - supplied : null,
      excess: ceiling ? null : supplied - demanded,
      status: binds
        ? ceiling
          ? 'Binding: too few goods for buyers'
          : 'Binding: goods go unsold'
        : 'Not binding: the market clears as usual',
      price,
      traded,
      demanded,
      supplied,
      oldPrice: m.price,
      oldQuantity: m.quantity,
      consumer,
      producer,
      consumerChange: consumer - consumerSurplus(m, m.quantity, m.price),
      producerChange: producer - producerSurplus(m, m.quantity, m.price),
      loss: binds ? totalSurplus(m, m.quantity) - totalSurplus(m, traded) : 0,
      schedule: qs.map((q) => ({
        q,
        demand: pos(demandPrice(m, q)),
        supply: pos(supplyPrice(m, q)),
        cap: i.limit,
      })),
    };
  },
  examples: [
    {
      title: 'Ceiling below equilibrium',
      inputs: {
        demandIntercept: 100,
        demandSlope: 1,
        supplyIntercept: 0,
        supplySlope: 1,
        limit: 40,
      },
      outputs: {
        shortage: 20,
        traded: 40,
        consumer: 1600,
        producer: 800,
        consumerChange: 350,
        producerChange: -450,
        loss: 100,
      },
    },
    {
      title: 'Floor above equilibrium',
      inputs: {
        demandIntercept: 100,
        demandSlope: 1,
        supplyIntercept: 0,
        supplySlope: 1,
        control: 'floor',
        limit: 60,
      },
      outputs: { excess: 20, shortage: null, traded: 40, consumer: 800, producer: 1600, loss: 100 },
    },
    {
      title: 'Ceiling that does not bind',
      inputs: {
        demandIntercept: 100,
        demandSlope: 1,
        supplyIntercept: 0,
        supplySlope: 1,
        limit: 70,
      },
      outputs: { shortage: 0, price: 50, traded: 50, loss: 0 },
    },
    {
      title: 'Ceiling below every seller’s cost',
      inputs: {
        demandIntercept: 120,
        demandSlope: 4,
        supplyIntercept: -30,
        supplySlope: 6,
        limit: 4,
      },
      outputs: { shortage: 104, traded: 0, consumer: 0, producer: 0, loss: 750 },
    },
  ],
});

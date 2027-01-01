import { defineFormula, f } from 'formulast';
import { num, up } from '../_shared/fields';

export default defineFormula({
  title: 'Kanban quantity',
  summary:
    'Finds how many kanban cards or containers a pull system needs to cover demand during replenishment.',
  about:
    'In a kanban loop each card authorizes one container of parts, so the number of cards caps the inventory in circulation. The classic Toyota formula covers expected demand over the replenishment lead time and adds a safety allowance for variation. Lead time should span the whole cycle: waiting for pickup, production or delivery, and the return to the point of use. The result is rounded up to a whole card. A two-bin system works when two cards are enough. Kanban suits steady demand; lumpy or seasonal usage needs frequent resizing.',
  tags: [
    'kanban',
    'number of kanbans',
    'kanban sizing',
    'kanban cards',
    'two bin system',
    'pull system',
    'lean manufacturing',
    'supermarket sizing',
  ],
  equation:
    'cards = ceil(demand × lead time × (1 + safety) ÷ container size)\nmaximum stock = cards × container size',
  sources: [{ title: 'Monden, Toyota Production System, 4th ed., CRC Press, 2011' }],
  inputs: {
    demand: f.number({ label: 'Demand per day', unit: 'units/day', min: 0.01, max: 1e9 }),
    lead: f.number({ label: 'Replenishment lead time', unit: 'days', min: 0.001, max: 1000 }),
    size: f.integer({ label: 'Units per container', min: 1, max: 1e8 }),
    safety: f.percent({ label: 'Safety allowance', min: 0, max: 300, default: 10 }),
  },
  outputs: {
    cards: f.integer({ label: 'Kanban cards' }),
    exact: num('Cards before rounding'),
    during: num('Demand during lead time', 'units', 1),
    maxStock: f.integer({ label: 'Maximum stock in the loop', unit: 'units' }),
    cover: num('Cover held in a full loop', 'days'),
    perCard: num('Time to empty one container', 'days'),
    twoBin: f.integer({ label: 'Bin size for a two-bin system', unit: 'units' }),
  },
  compute: ({ demand, lead, size, safety }) => {
    const during = demand * lead;
    const need = during * (1 + safety / 100);
    const exact = need / size;
    const cards = Math.max(1, up(exact));
    return {
      cards,
      exact,
      during,
      maxStock: cards * size,
      cover: (cards * size) / demand,
      perCard: size / demand,
      twoBin: up(need),
    };
  },
  examples: [
    {
      title: 'Fasteners from a supermarket',
      inputs: { demand: 500, lead: 2, size: 100 },
      outputs: { cards: 11, exact: 11, maxStock: 1100, cover: 2.2, during: 1000 },
    },
    {
      title: 'Half-day replenishment',
      inputs: { demand: 1200, lead: 0.5, size: 50, safety: 20 },
      outputs: { cards: 15, exact: 14.4, maxStock: 750, cover: 0.625, twoBin: 720 },
    },
  ],
});

import { borrow, compose, defineFormula, f, refuse } from 'formulast';
import budget from '../../finance/budget/formula';

const us = (c: object) => ({ units: { us: c } });

export default defineFormula({
  title: 'Heating plan',
  summary: 'Estimates the cost of heating a home in three steps.',
  about: 'A fixture for tests. It has steps, unit conversion, and a composed formula.',
  tags: ['heating', 'plan'],
  steps: [
    {
      title: 'Home',
      help: 'Tell us about the space.',
      inputs: ['units', 'kind', 'area', 'floors', 'rooms'],
    },
    { title: 'Heating', inputs: ['fuel', 'power', 'price', 'loads'], outputs: ['need'] },
    { title: 'Budget', inputs: ['salary', 'grant'], outputs: ['cost'] },
  ],
  inputs: {
    units: f.choice({ label: 'Units', options: { metric: 'Metric', us: 'US' }, default: 'metric' }),
    kind: f.choice({ label: 'Home', options: { flat: 'Flat', house: 'House' }, default: 'flat' }),
    area: f.number({
      label: 'Floor area',
      unit: 'm²',
      min: 10,
      max: 1000,
      follows: us({ unit: 'ft²', min: 100, max: 11000 }),
    }),
    floors: f.integer({ label: 'Floors', min: 1, max: 5, when: { kind: 'house' } }),
    rooms: f.list({
      label: 'Cold rooms',
      of: f.text({ label: 'Room' }),
      max: 10,
      default: [],
      when: [{ kind: 'house' }, { area: { above: 150 } }],
    }),
    fuel: f.choice({ label: 'Fuel', options: { gas: 'Gas', pump: 'Heat pump' }, default: 'gas' }),
    power: f.number({
      label: 'Heat needed',
      unit: 'W/m²',
      min: 10,
      max: 500,
      default: 60,
      follows: [
        { when: { kind: 'house' }, default: 80 },
        { when: { kind: 'house', fuel: 'pump' }, default: 70, help: 'Heat pumps run cooler.' },
      ],
    }),
    price: f.money({
      label: 'Energy price',
      unit: '/kWh',
      min: 0.01,
      max: 5,
      default: 0.1,
      follows: { fuel: { pump: { default: 0.3 } } },
    }),
    loads: f.table({
      label: 'Extras',
      max: 5,
      default: [{ what: 'Hot water', kwh: 2000, cop: 3 }],
      columns: {
        what: f.text({ label: 'Extra' }),
        kwh: f.number({ label: 'Energy', unit: 'kWh', min: 0, max: 1e5, help: 'Per year.' }),
        cop: f.number({ label: 'Efficiency', min: 1, max: 6, default: 3, when: { fuel: 'pump' } }),
      },
    }),
    salary: borrow(budget, 'salary', { label: 'Monthly pay' }),
    grant: f.money({ label: 'Grant', min: 0, max: 1e5, default: 0, when: { eligible: true } }),
  },
  outputs: {
    cost: f.money({ label: 'Heating per month' }),
    need: f.number({ label: 'Peak heat', unit: 'W', si: true }),
    left: f.money({ label: 'Left after heating' }),
    eligible: f.hidden(f.boolean({ label: 'Eligible' })),
  },
  compute: (i) => {
    const m2 = i.units === 'us' ? i.area / 10.7639 : i.area;
    const floors = i.kind === 'house' ? i.floors : 1;
    const need = m2 * i.power * (1 + 0.1 * (floors - 1));
    const eff = i.fuel === 'pump' ? 3 : 0.9;
    const kwh =
      (need * 1.5) / eff +
      i.loads.reduce((t, l) => t + l.kwh / (i.fuel === 'pump' ? l.cop : 1), 0) +
      i.rooms.length * 100;
    const eligible = i.fuel === 'pump' && need > 3000;
    const cost = Math.max(0, (kwh * i.price - (eligible ? i.grant : 0)) / 12);
    if (cost > i.salary) refuse('Heating costs more than the monthly pay.', 'salary');
    const b = compose(
      budget,
      { salary: i.salary, side: 0, costs: [{ item: 'Heating', kind: 'home', amount: cost }] },
      { salary: 'salary' },
    );
    return { cost, need, left: b.left, eligible };
  },
  examples: [
    { title: 'Flat', inputs: { area: 50 }, outputs: { need: 3000, eligible: false } },
    {
      title: 'House',
      inputs: { kind: 'house', area: 120, floors: 2, rooms: ['Attic'], fuel: 'pump' },
      outputs: { eligible: true },
    },
  ],
});

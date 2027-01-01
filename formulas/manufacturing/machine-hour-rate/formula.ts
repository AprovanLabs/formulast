import { check, defineFormula, f } from 'formulast';
import { cash, extra, num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'Machine hour rate',
  summary:
    'Works out what one productive hour on a machine costs, including ownership, upkeep, and energy.',
  about:
    'Job shops and cost accountants use the machine hour rate to quote work and absorb overhead. Yearly ownership costs are spread over the hours the machine actually produces, so low utilization makes every hour dearer. Depreciation is straight-line, and the cost of capital is charged on the average amount tied up over the machine’s life. Energy depends on the rated power and the average load while running. Add operator labor for a full work-center rate, or leave it out if labor is costed separately.',
  tags: [
    'machine hour rate',
    'machine cost per hour',
    'hourly machine rate',
    'cnc hourly rate',
    'work center rate',
    'shop rate',
    'cost accounting',
  ],
  equation:
    'productive hours = scheduled hours × utilization\ndepreciation = (price − salvage) ÷ life\ncost of capital = (price + salvage) ÷ 2 × interest rate\nrate = yearly fixed costs ÷ productive hours + kW × load × energy price + other hourly costs',
  chart: { type: 'bar', table: 'parts', x: 'item', y: ['cost'], title: 'Cost per hour' },
  inputs: {
    price: f.money({ label: 'Installed cost of the machine', min: 0, max: 1e10 }),
    life: f.number({ label: 'Useful life', unit: 'years', min: 0.5, max: 100, default: 10 }),
    scheduled: f.number({
      label: 'Scheduled hours per year',
      unit: 'h',
      min: 1,
      max: 8784,
      default: 2000,
    }),
    utilization: f.percent({ label: 'Utilization', min: 1, max: 100, default: 80 }),
    upkeep: f.percent({
      label: 'Maintenance per year, share of cost',
      min: 0,
      max: 100,
      default: 5,
    }),
    power: f.number({ label: 'Rated power', unit: 'kW', min: 0, max: 1e6, default: 0 }),
    tariff: f.number({
      label: 'Energy price per kWh',
      min: 0,
      max: 100,
      step: 0.01,
      default: 0.15,
    }),
    labor: extra(
      'Operator labor per hour',
      'Use a fraction of the wage when one person tends several machines.',
    ),
    salvage: extra('Salvage value', undefined, true),
    interest: f.percent({ label: 'Cost of capital', min: 0, max: 50, default: 0, advanced: true }),
    space: extra('Floor space per year', undefined, true),
    insurance: extra('Insurance and other fixed costs per year', undefined, true),
    load: f.percent({ label: 'Average power load', min: 0, max: 100, default: 60, advanced: true }),
    consumables: extra('Tooling and consumables per hour', undefined, true),
  },
  outputs: {
    rate: cash('Cost per hour'),
    machine: cash('Cost per hour without labor'),
    fixedHour: cash('Fixed cost per hour'),
    depreciation: cash('Depreciation per hour'),
    energy: cash('Energy per hour'),
    hours: num('Productive hours per year', 'h', 0),
    annual: cash('Total cost per year'),
    parts: f.table({
      label: 'Breakdown',
      columns: { item: f.text({ label: 'Item' }), cost: cash('Per hour'), share: pct('Share') },
    }),
  },
  compute: (i) => {
    check(i.salvage <= i.price, 'Salvage value can’t exceed the cost of the machine.', 'salvage');
    const hours = (i.scheduled * i.utilization) / 100;
    const dep = (i.price - i.salvage) / i.life / hours;
    const cap = (((i.price + i.salvage) / 2) * i.interest) / 100 / hours;
    const fixed: [string, number][] = [
      ['Depreciation', dep],
      ['Capital', cap],
      ['Maintenance', (i.price * i.upkeep) / 100 / hours],
      ['Floor space', i.space / hours],
      ['Other fixed', i.insurance / hours],
    ];
    const energy = ((i.power * i.load) / 100) * i.tariff;
    const fixedHour = fixed.reduce((s, x) => s + x[1], 0);
    const machine = fixedHour + energy + i.consumables;
    const rate = machine + i.labor;
    const all: [string, number][] = [
      ...fixed,
      ['Energy', energy],
      ['Consumables', i.consumables],
      ['Labor', i.labor],
    ];
    return {
      rate,
      machine,
      fixedHour,
      depreciation: dep,
      energy,
      hours,
      annual: rate * hours,
      parts: all
        .filter((x) => x[1] > 0)
        .map(([item, cost]) => ({ item, cost, share: (100 * cost) / rate })),
    };
  },
  examples: [
    {
      title: 'CNC machining center',
      inputs: {
        price: 250000,
        salvage: 25000,
        life: 10,
        interest: 6,
        upkeep: 4,
        space: 6000,
        insurance: 2500,
        scheduled: 4000,
        utilization: 75,
        power: 20,
        tariff: 0.15,
        consumables: 3,
        labor: 35,
      },
      outputs: {
        rate: 56.21666667,
        machine: 21.21666667,
        fixedHour: 16.41666667,
        energy: 1.8,
        hours: 3000,
        annual: 168650,
        depreciation: 7.5,
      },
    },
    {
      title: 'Small press',
      inputs: { price: 40000, life: 8, power: 5, load: 50, tariff: 0.2 },
      outputs: { rate: 4.875, fixedHour: 4.375, energy: 0.5, hours: 1600 },
    },
  ],
  refusals: [{ inputs: { price: 1000, salvage: 2000 }, message: 'Salvage' }],
});

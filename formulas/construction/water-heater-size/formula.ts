import { check, defineFormula, f } from 'formulast';
import { GAL, M, measure, unitsInput, W_PER_BTUH } from '../_shared/measures';

const POWER = measure('kW', 'BTU/h', W_PER_BTUH / 1000);
const ENERGY = measure('kWh', 'BTU', (W_PER_BTUH * 3600) / 3.6e6);
const tank = { type: 'tank' };
const tankless = { type: 'tankless' };
const uses = (label: string, gal: number) =>
  f.integer({
    label,
    min: 0,
    max: 100,
    default: 0,
    when: tank,
    help: `Times in the busiest hour, at ${Math.round(gal * GAL)} L each.`,
    follows: { units: { imperial: { help: `Times in the busiest hour, at ${gal} gal each.` } } },
  });
const taps = (label: string) =>
  f.integer({
    label,
    min: 0,
    max: 50,
    default: 0,
    when: tankless,
    help: 'Running at the same time.',
  });

export default defineFormula({
  title: 'Water heater size',
  summary:
    'Finds the first-hour rating a tank water heater needs, or the flow and power for a tankless one.',
  about:
    'For a tank, count the hot water uses in your busiest hour. The per-use amounts come from the US Department of Energy worksheet, and the total is the first-hour rating to look for on the label. That rating is larger than the tank itself, because the heater keeps reheating during the hour. For a tankless heater, add up the fixtures that run at the same time and use the coldest incoming water of the year. The whole flow is treated as heated to the set temperature, which errs on the safe side. Compare the result with the maker’s chart for that temperature rise.',
  tags: [
    'water heater',
    'first hour rating',
    'tankless',
    'hot water',
    'on demand water heater',
    'peak hour demand',
    'temperature rise',
    'what size water heater',
  ],
  equation:
    'first-hour rating ≥ Σ uses in busiest hour × water per use\ntankless flow = Σ flow of fixtures running together\nheat output (kW) = flow (L/s) × 4.186 × temperature rise (°C)\ninput = heat output ÷ efficiency',
  sources: [
    {
      title: 'US Department of Energy, Sizing a New Water Heater (archived)',
      url: 'https://web.archive.org/web/2024/https://www.energy.gov/energysaver/sizing-new-water-heater',
    },
  ],
  caution:
    'Electric tankless heaters can draw more current than a home’s service can spare. Have the gas supply or electrical circuit checked before buying.',
  inputs: {
    units: unitsInput('L, kW', 'gal, BTU'),
    type: f.choice({
      label: 'Heater type',
      default: 'tank',
      options: { tank: 'Storage tank', tankless: 'Tankless' },
    }),
    showers: f.integer({
      label: 'Showers in the busiest hour',
      min: 0,
      max: 100,
      default: 0,
      when: tank,
    }),
    perShower: M.liters.def('Hot water per shower', 75, 20, 1, 1000, { when: tank }),
    sinks: uses('Hand washing or shaving', 2),
    handDishes: uses('Hand dishwashing or food prep', 3),
    dishwasher: uses('Dishwasher loads', 7),
    laundry: uses('Clothes washer loads', 15),
    washer: f.choice({
      label: 'Washer type',
      default: 'front',
      options: { front: 'Front-loading', top: 'Top-loading' },
      when: tank,
      help: 'Top-loaders are counted at 95 L (25 gal) a load.',
    }),
    extra: M.liters.def('Other hot water in that hour', 0, 0, 0, 10000, {
      when: tank,
      help: 'For example a bath.',
    }),
    showersOn: taps('Showers running'),
    showerFlow: M.flow.def('Flow per shower', 9.5, 2.5, 0.5, 100, { when: tankless }),
    tapsOn: taps('Faucets running'),
    tapFlow: M.flow.def('Flow per faucet', 4, 1, 0.5, 100, { when: tankless }),
    otherFlow: M.flow.def('Other flow at the same time', 0, 0, 0, 1000, {
      when: tankless,
      help: 'For example a dishwasher or washer.',
    }),
    inlet: M.temp.def('Incoming water temperature', 10, 50, 0, 40, { us: [33, 100] }),
    outlet: M.temp.def('Hot water temperature', 50, 120, 30, 90, { us: [90, 190] }),
    efficiency: f.percent({
      label: 'Heater efficiency',
      min: 30,
      max: 100,
      default: 95,
      when: tankless,
      help: 'About 80% for a standard gas unit, 95% for condensing gas, 98% for electric.',
    }),
  },
  outputs: {
    fhr: M.liters.outOpt('First-hour rating needed', 0),
    flow: M.flow.outOpt('Flow needed', 1, { decimals: 2 }),
    rise: M.delta.out('Temperature rise', 1, { decimals: 0 }),
    energy: ENERGY.outOpt('Heat in that water', 1, { decimals: 0 }),
    output: POWER.outOpt('Heat delivered to the water', 1, { decimals: 0 }),
    input: POWER.outOpt('Heater input rating needed', 1, { decimals: 0 }),
    amps: f.optional(
      f.number({
        label: 'Current if electric at 240 V',
        unit: 'A',
        decimals: 0,
        help: 'Single-phase supply, at the efficiency entered.',
      }),
    ),
  },
  compute: (i) => {
    const u = i.units;
    const rise = M.temp.si(i.outlet, u) - M.temp.si(i.inlet, u);
    check(rise > 0, 'The hot water must be warmer than the incoming water.', 'outlet');
    const none = { fhr: null, flow: null, energy: null, output: null, input: null, amps: null };
    const base = { ...none, rise: M.delta.show(rise, u) };
    if (i.type === 'tank') {
      const gal =
        2 * i.sinks +
        3 * i.handDishes +
        7 * i.dishwasher +
        (i.washer === 'top' ? 25 : 15) * i.laundry;
      const liters = i.showers * M.liters.si(i.perShower, u) + gal * GAL + M.liters.si(i.extra, u);
      check(liters > 0, 'Enter at least one hot water use.', 'showers');
      return {
        ...base,
        fhr: M.liters.show(liters, u),
        energy: ENERGY.show((liters * 4.186 * rise) / 3600, u),
      };
    }
    const flow = M.flow.si(i.showersOn * i.showerFlow + i.tapsOn * i.tapFlow + i.otherFlow, u);
    check(flow > 0, 'Enter at least one fixture.', 'showersOn');
    const kw = (flow / 60) * 4.186 * rise;
    const input = kw / (i.efficiency / 100);
    return {
      ...base,
      flow: M.flow.show(flow, u),
      output: POWER.show(kw, u),
      input: POWER.show(input, u),
      amps: (input * 1000) / 240,
    };
  },
  examples: [
    {
      title: 'DOE example: three showers',
      inputs: { units: 'imperial', showers: 3, sinks: 1, handDishes: 1 },
      outputs: { fhr: 65, rise: 70 },
    },
    {
      title: 'Evening with laundry',
      inputs: { showers: 2, dishwasher: 1, laundry: 1, washer: 'top' },
      outputs: { fhr: 271.1332, energy: 12.6107 },
      tolerance: 0.0001,
    },
    {
      title: 'DOE tankless example',
      inputs: {
        units: 'imperial',
        type: 'tankless',
        showersOn: 1,
        tapsOn: 1,
        tapFlow: 0.75,
        efficiency: 80,
      },
      outputs: { flow: 3.25, rise: 70, output: 113893.0043, input: 142366.2554 },
      tolerance: 0.001,
    },
    {
      title: 'Electric tankless for one shower',
      inputs: { type: 'tankless', showersOn: 1, efficiency: 98 },
      outputs: { flow: 9.5, output: 26.5113, input: 27.0524, amps: 112.7183 },
      tolerance: 0.0001,
    },
  ],
  refusals: [
    { inputs: {}, message: 'at least one' },
    { inputs: { showers: 1, inlet: 40, outlet: 35 }, message: 'warmer' },
  ],
});

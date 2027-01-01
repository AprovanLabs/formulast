import { defineFormula, f } from 'formulast';
import { GAL, need, num, only, opt, out, units, us } from '../_shared/fields';

const TON = 3.5168528421; // kW
const flowU = us('US gal/min');

export default defineFormula({
  title: 'Cooling tower water use',
  summary: 'Estimates evaporation, blowdown, and makeup water for an open cooling tower.',
  about:
    'Most of the heat a cooling tower rejects leaves as evaporated water, and the rest warms the air. If all the heat left as vapor, just under 1% of circulation would evaporate for each 10 °F (5.6 K) of range. Taking 85% of that is close to the common design rule of 0.85% per 10 °F; the share falls in cold weather. Dissolved solids stay behind, so some water is bled off to hold the cycles of concentration. Drift carries the same concentrated water and counts toward blowdown. Makeup equals evaporation plus blowdown plus drift. Raising cycles saves the most water below about five cycles.',
  tags: [
    'cooling tower',
    'blowdown',
    'makeup water',
    'cycles of concentration',
    'evaporation loss',
    'drift loss',
    'water treatment',
    'cooling tower water consumption',
  ],
  equation:
    'Q = ṁ cp ΔT\nE = share × Q ÷ hfg (2,430 kJ/kg)\nB + D = E ÷ (cycles − 1)\nM = E + B + D = E × cycles ÷ (cycles − 1)',
  sources: [
    {
      title: 'US DOE FEMP, Best Management Practice #10: Cooling Tower Management',
      url: 'https://www.energy.gov/femp/best-management-practice-10-cooling-tower-management',
    },
    { title: "Perry's Chemical Engineers' Handbook, cooling towers" },
  ],
  inputs: {
    units,
    basis: f.choice({
      label: 'Load given as',
      options: { heat: 'Heat rejected', flow: 'Circulation rate' },
      default: 'heat',
    }),
    heat: only({ basis: 'heat' }, 'Heat rejected', 'kW', 0.1, 1e8, {
      follows: us('tons', { help: 'Refrigeration tons of heat rejected, 12,000 Btu/h each.' }),
    }),
    circulation: only({ basis: 'flow' }, 'Circulation rate', 'm³/h', 0.01, 1e7, { follows: flowU }),
    range: num('Range (hot minus cold water)', 'K', 0.5, 50, {
      default: 5.5,
      follows: us('°F', { max: 90, default: 10 }),
    }),
    cycles: num('Cycles of concentration', '', 1.1, 50, { default: 4, step: 0.5 }),
    share: f.percent({
      label: 'Share of heat removed by evaporation',
      min: 30,
      max: 100,
      default: 85,
      advanced: true,
    }),
    drift: f.percent({
      label: 'Drift, share of circulation',
      min: 0,
      max: 1,
      step: 0.005,
      default: 0.005,
      advanced: true,
    }),
    hours: num('Operating hours per day', 'h', 0.1, 24, { default: 24, advanced: true }),
    price: opt('Water and sewer cost', '$/m³', 0, 1000, {
      advanced: true,
      follows: us('$/1000 gal'),
    }),
  },
  outputs: {
    makeup: out('Makeup water', 'm³/h', { follows: flowU }),
    evaporation: out('Evaporation', 'm³/h', { follows: flowU }),
    blowdown: out('Blowdown', 'm³/h', { follows: flowU }),
    driftLoss: out('Drift', 'm³/h', { follows: flowU }),
    daily: out('Makeup per day', 'm³', { decimals: 1, follows: us('US gal', { decimals: 0 }) }),
    load: out('Heat rejected', 'kW', { decimals: 0, follows: us('tons', { decimals: 1 }) }),
    flow: out('Circulation rate', 'm³/h', { decimals: 1, follows: flowU }),
    cost: f.optional(f.money({ label: 'Water cost per day' })),
    table: f.table({
      label: 'Effect of cycles',
      columns: {
        c: out('Cycles'),
        b: out('Blowdown + drift', 'm³/h', { follows: flowU }),
        m: out('Makeup', 'm³/h', { follows: flowU }),
      },
    }),
  },
  compute: (i) => {
    const imp = i.units === 'us';
    const toM3h = imp ? (GAL * 60) / 1000 : 1;
    const dT = imp ? i.range / 1.8 : i.range;
    const cp = 4.186; // kJ/kg·K; 1 m³/h = 1/3.6 kg/s
    const kwPer = (cp * dT) / 3.6;
    const circ =
      i.basis === 'flow'
        ? need(i.circulation, 'circulation', 'the circulation rate') * toM3h
        : (need(i.heat, 'heat', 'the heat rejected') * (imp ? TON : 1)) / kwPer;
    const kw = circ * kwPer;
    const e = ((i.share / 100) * kw * 3.6) / 2430;
    const d = (circ * i.drift) / 100;
    const b = Math.max(0, e / (i.cycles - 1) - d);
    const m = e + b + d;
    const show = (v: number) => v / toM3h;
    const day = m * i.hours;
    const dayShown = imp ? (day * 1000) / GAL : day;
    return {
      makeup: show(m),
      evaporation: show(e),
      blowdown: show(b),
      driftLoss: show(d),
      daily: dayShown,
      load: imp ? kw / TON : kw,
      flow: show(circ),
      cost: i.price === null ? null : (imp ? dayShown / 1000 : day) * i.price,
      table: [2, 3, 4, 5, 6, 8, 10].map((c) => ({
        c,
        b: show(e / (c - 1)),
        m: show((e * c) / (c - 1)),
      })),
    };
  },
  examples: [
    {
      title: '500 m³/h tower at 4 cycles',
      inputs: { basis: 'flow', circulation: 500, price: 3 },
      outputs: {
        evaporation: 4.02665638,
        makeup: 5.36887517,
        blowdown: 1.31721879,
        load: 3197.63889,
        cost: 386.559012,
      },
    },
    {
      title: 'All heat removed by evaporation',
      inputs: {
        units: 'us',
        basis: 'flow',
        circulation: 1000,
        range: 10,
        share: 100,
        cycles: 3,
        drift: 0,
      },
      outputs: { evaporation: 9.57018747, blowdown: 4.78509374, makeup: 14.3552812 },
    },
    {
      title: '400 tons of heat rejection',
      inputs: { units: 'us', basis: 'heat', heat: 400, cycles: 5 },
      outputs: { flow: 958.794622, evaporation: 7.79946764, makeup: 9.74933455 },
    },
  ],
});

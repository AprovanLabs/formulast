import { check, defineFormula, f } from 'formulast';
import { M, unitsInput } from '../_shared/measures';

export default defineFormula({
  title: 'Well pressure tank',
  summary: 'Sizes a well pressure tank so the pump runs long enough on each cycle.',
  about:
    'Drawdown is the water a tank delivers between the pump stopping and starting again. To keep the motor from cycling too often, it should hold at least the pump’s output for the minimum run time, commonly one minute for motors under 2 hp and two minutes for larger ones. Only part of a tank’s volume is usable drawdown. That share follows from Boyle’s law, assuming the air precharge equals the cut-in pressure. Makers’ drawdown tables are usually a little lower, so check the table for the tank you buy. Variable-speed pumps need much smaller tanks.',
  tags: [
    'pressure tank',
    'well tank',
    'drawdown',
    'well pump',
    'bladder tank',
    'pressure switch',
    'short cycling',
    'what size pressure tank',
  ],
  equation:
    'drawdown = pump flow × minimum run time\ndrawdown factor = 1 − (cut-in + atmosphere) ÷ (cut-out + atmosphere)\ntank volume = drawdown ÷ drawdown factor',
  sources: [
    {
      title: 'Water Well Journal, Tank Selection by the Numbers',
      url: 'https://waterwelljournal.com/tank-selection-by-the-numbers/',
    },
    {
      title: 'Amtrol, Well-X-Trol Installation & Operation Instructions',
      url: 'https://www.amtrol.com/wp-content/uploads/2025/08/9015-868-MC10185-07_25-WXT-IO-manual.pdf',
    },
  ],
  caution:
    'An overpressured tank can rupture. Stay within the tank’s working pressure, keep a working relief valve at the tank, and confirm the size and precharge with the maker’s data.',
  inputs: {
    units: unitsInput('L, bar', 'gal, psi'),
    flow: M.flow.need('Pump flow rate', 1, 10000),
    runTime: f.number({
      label: 'Minimum pump run time',
      unit: 'min',
      min: 0.25,
      max: 30,
      default: 1,
      help: '1 min for motors under 2 hp (1.5 kW), 2 min for 2 hp and up. Check the motor maker’s figure.',
    }),
    cutIn: M.bar.def('Cut-in pressure', 2, 40, 0.3, 20, {
      us: [5, 300],
      help: 'Where the pump starts.',
    }),
    cutOut: M.bar.def('Cut-out pressure', 3.5, 60, 0.5, 25, {
      us: [8, 350],
      help: 'Where the pump stops.',
    }),
    existing: M.liters.opt('Volume of a tank you have in mind', 1, 100000, {
      help: 'Optional. Total tank volume, to compare.',
    }),
  },
  outputs: {
    tank: M.liters.out('Minimum total tank volume', 0, { decimals: 1 }),
    drawdown: M.liters.out('Drawdown needed', 1),
    factor: f.percent({ label: 'Usable share of the tank', decimals: 1 }),
    have: M.liters.outOpt('Drawdown of that tank', 1),
    haveRun: f.optional(f.number({ label: 'Run time with that tank', unit: 'min', decimals: 1 })),
    note: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const u = i.units;
    const on = M.bar.si(i.cutIn, u);
    const off = M.bar.si(i.cutOut, u);
    check(off > on, 'The cut-out pressure must be higher than the cut-in pressure.', 'cutOut');
    const atm = 1.01325;
    const k = 1 - (on + atm) / (off + atm);
    const draw = i.flow * i.runTime;
    return {
      tank: draw / k,
      drawdown: draw,
      factor: k * 100,
      have: i.existing === null ? null : i.existing * k,
      haveRun: i.existing === null ? null : (i.existing * k) / i.flow,
      note:
        M.bar.show(off, 'imperial') > 150 + 1e-6
          ? 'Above 150 psi (about 10 bar), the working limit of many residential tanks. Use a tank rated for this pressure.'
          : null,
    };
  },
  examples: [
    {
      title: '10 gpm pump on a 40/60 switch',
      inputs: { units: 'imperial', flow: 10, existing: 44 },
      outputs: { tank: 37.348, drawdown: 10, factor: 26.7752, have: 11.7811, haveRun: 1.1781 },
      tolerance: 0.001,
    },
    {
      title: '18 gpm pump, 2 minutes, 45/65 psi',
      inputs: { units: 'imperial', flow: 18, runTime: 2, cutIn: 45, cutOut: 65 },
      outputs: { tank: 143.4527, drawdown: 36, factor: 25.0954 },
      tolerance: 0.01,
    },
    {
      title: 'Metric system, 2 to 3.5 bar',
      inputs: { flow: 50 },
      outputs: { tank: 150.4417, drawdown: 50, factor: 33.2355 },
      tolerance: 0.0001,
    },
    {
      title: 'Pressure beyond common household tanks',
      inputs: { units: 'imperial', flow: 10, cutIn: 150, cutOut: 200 },
      outputs: {
        tank: 42.93919,
        factor: 23.288749,
        note: 'Above 150 psi (about 10 bar), the working limit of many residential tanks. Use a tank rated for this pressure.',
      },
    },
  ],
  refusals: [{ inputs: { flow: 50, cutIn: 3, cutOut: 2 }, message: 'higher' }],
});

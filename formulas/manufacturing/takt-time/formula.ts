import { check, defineFormula, f } from 'formulast';
import { num, pct, up } from '../_shared/fields';

export default defineFormula({
  title: 'Takt time',
  summary: 'Finds the pace production must keep to meet demand and how many operators that takes.',
  about:
    'Takt time is the heartbeat of a lean line: one finished unit has to come off the end every takt interval to satisfy customers. It depends only on demand and the time available after breaks and other planned stops. Dividing the total hands-on work in one unit by the takt time gives the number of operators needed. Lower the efficiency allowance to cover walking, imbalance, and minor stoppages. Compare takt with the actual cycle time of the slowest station to see whether the line can keep up.',
  tags: [
    'takt time',
    'takt',
    'lean manufacturing',
    'cycle time',
    'operators required',
    'production rate',
    'how to calculate takt time',
  ],
  equation:
    'available time = (shift length − planned stops) × shifts\ntakt time = available time ÷ demand\noperators = work content ÷ (takt time × efficiency), rounded up',
  sources: [
    {
      title: 'Lean Enterprise Institute: Takt time',
      url: 'https://www.lean.org/lexicon-terms/takt-time/',
    },
  ],
  inputs: {
    demand: f.number({ label: 'Demand per day', unit: 'units', min: 0.01, max: 1e9 }),
    shift: f.number({ label: 'Shift length', unit: 'min', min: 1, max: 1440, default: 480 }),
    stops: f.number({
      label: 'Planned stops per shift',
      unit: 'min',
      min: 0,
      max: 1440,
      default: 30,
      help: 'Breaks, meetings, and cleaning.',
    }),
    shifts: f.integer({ label: 'Shifts per day', min: 1, max: 4, default: 1 }),
    work: f.optional(
      f.number({
        label: 'Work content per unit',
        unit: 's',
        min: 0.01,
        max: 1e8,
        help: 'Optional. Total labor time to build one unit.',
      }),
    ),
    cycle: f.optional(
      f.number({
        label: 'Actual cycle time',
        unit: 's',
        min: 0.01,
        max: 1e8,
        help: 'Optional. Time between finished units today.',
      }),
    ),
    efficiency: f.percent({
      label: 'Operator efficiency',
      min: 10,
      max: 100,
      default: 100,
      advanced: true,
    }),
  },
  outputs: {
    takt: num('Takt time', 's/unit'),
    taktMin: num('Takt time in minutes', 'min/unit'),
    perHour: num('Required rate', 'units/h'),
    available: num('Available time per day', 'min', 1),
    operators: f.optional(f.integer({ label: 'Operators needed' })),
    exact: f.optional(num('Operators before rounding')),
    capacity: f.optional(f.integer({ label: 'Daily output at the actual cycle time' })),
    load: f.optional(pct('Cycle time as a share of takt')),
    verdict: f.optional(f.text({ label: 'Pace check' })),
  },
  compute: ({ demand, shift, stops, shifts, work, cycle, efficiency }) => {
    check(stops < shift, 'Planned stops must be shorter than the shift.', 'stops');
    check(shift * shifts <= 1440, 'The shifts add up to more than 24 hours.', 'shifts');
    const t = (shift - stops) * shifts * 60;
    const takt = t / demand;
    const exact = work === null ? null : work / ((takt * efficiency) / 100);
    return {
      takt,
      taktMin: takt / 60,
      perHour: 3600 / takt,
      available: t / 60,
      operators: exact === null ? null : up(exact),
      exact,
      capacity: cycle === null ? null : Math.floor(t / cycle + 1e-9),
      load: cycle === null ? null : (100 * cycle) / takt,
      verdict:
        cycle === null
          ? null
          : cycle <= takt
            ? 'The line keeps up with demand'
            : 'The line is too slow for demand',
    };
  },
  examples: [
    {
      title: 'Single-shift assembly cell',
      inputs: { demand: 450, work: 200, cycle: 55 },
      outputs: {
        takt: 60,
        perHour: 60,
        available: 450,
        exact: 3.333333333,
        operators: 4,
        capacity: 490,
      },
    },
    {
      title: 'Two shifts at 85% efficiency',
      inputs: { demand: 1200, shift: 450, shifts: 2, work: 150, efficiency: 85, cycle: 45 },
      outputs: {
        takt: 42,
        perHour: 85.71428571,
        available: 840,
        exact: 4.201680672,
        operators: 5,
        capacity: 1120,
        verdict: 'The line is too slow for demand',
      },
    },
  ],
  refusals: [{ inputs: { demand: 100, shift: 60, stops: 60 }, message: 'shorter' }],
});

import { check, defineFormula, f } from 'formulast';
import { showDuration } from '../_shared/units';

const DAY = 86400;
const PERIODS = {
  day: ['Day', DAY],
  week: ['Week', 7 * DAY],
  month: ['Month (30 days)', 30 * DAY],
  quarter: ['Quarter', 91.25 * DAY],
  year: ['Year (365 days)', 365 * DAY],
} as const;
type Period = keyof typeof PERIODS;

const NINES = [99, 99.5, 99.9, 99.95, 99.99, 99.999];

export default defineFormula({
  title: 'Uptime and downtime',
  summary:
    'Converts an availability target into allowed downtime, or measured downtime into availability.',
  about:
    'Service level agreements state availability as a percentage of a period. Each extra nine cuts the allowed downtime tenfold: 99.9% allows about 8.8 hours a year and 99.99% about 53 minutes. Enter the downtime you actually had to see the availability achieved and how much of the allowance is left. Contracts differ on what counts as downtime and how long a month is, so check yours.',
  tags: [
    'uptime',
    'sla',
    'downtime',
    'availability',
    'nines',
    'five nines',
    'sre',
    'reliability',
    'slo',
    'how much downtime is allowed',
  ],
  equation: 'allowed downtime = period × (1 − availability)\nachieved = 1 − downtime ÷ period',
  inputs: {
    target: f.percent({ label: 'Availability target', min: 0, max: 100, step: 0.01 }),
    period: f.choice<Period>({
      label: 'Period',
      default: 'month',
      options: {
        day: 'Day',
        week: 'Week',
        month: 'Month (30 days)',
        quarter: 'Quarter (91.25 days)',
        year: 'Year (365 days)',
      },
    }),
    downtime: f.optional(
      f.number({
        label: 'Actual downtime in the period',
        unit: 'min',
        min: 0,
        max: 525600,
        help: 'Optional. Shows the availability achieved.',
      }),
    ),
  },
  outputs: {
    allowed: f.text({ label: 'Allowed downtime' }),
    allowedMinutes: f.number({ label: 'Allowed in minutes', unit: 'min' }),
    achieved: f.optional(f.percent({ label: 'Availability achieved', decimals: 4 })),
    remaining: f.optional(
      f.number({
        label: 'Allowance left',
        unit: 'min',
        help: 'Negative when the target was missed.',
      }),
    ),
    status: f.optional(f.text({ label: 'Outcome' })),
    nines: f.table({
      label: 'Common targets',
      columns: {
        level: f.text({ label: 'Availability' }),
        perDay: f.text({ label: 'Per day' }),
        perMonth: f.text({ label: 'Per 30 days' }),
        perYear: f.text({ label: 'Per year' }),
      },
    }),
  },
  compute: ({ target, period, downtime }) => {
    const span = PERIODS[period][1];
    const down = (pct: number, s: number) => (s * (100 - pct)) / 100;
    const allowed = down(target, span);
    let achieved: number | null = null;
    let remaining: number | null = null;
    let status: string | null = null;
    if (downtime !== null) {
      check(downtime * 60 <= span, 'Downtime cannot be longer than the period.', 'downtime');
      achieved = (1 - (downtime * 60) / span) * 100;
      remaining = allowed / 60 - downtime;
      status =
        remaining >= -1e-9 ? 'Target met' : `Target missed by ${showDuration(-remaining * 60)}`;
    }
    return {
      allowed: showDuration(allowed),
      allowedMinutes: allowed / 60,
      achieved,
      remaining,
      status,
      nines: NINES.map((n) => ({
        level: `${n}%`,
        perDay: showDuration(down(n, DAY)),
        perMonth: showDuration(down(n, 30 * DAY)),
        perYear: showDuration(down(n, 365 * DAY)),
      })),
    };
  },
  examples: [
    {
      title: '99.9% monthly with 30 minutes down',
      inputs: { target: 99.9, downtime: 30 },
      outputs: {
        allowed: '43 min 12 s',
        allowedMinutes: 43.2,
        achieved: 99.93055556,
        remaining: 13.2,
        status: 'Target met',
      },
    },
    {
      title: 'Three nines over a year',
      inputs: { target: 99.9, period: 'year' },
      outputs: {
        allowed: '8 h 46 min',
        allowedMinutes: 525.6,
        achieved: null,
        nines: [
          { perDay: '14 min 24 s', perMonth: '7 h 12 min' },
          { perDay: '7 min 12 s' },
          { perDay: '1 min 26 s' },
          { perDay: '43.2 s' },
          { perDay: '8.64 s', perYear: '52 min 34 s' },
          { perDay: '864 ms', perMonth: '25.9 s', perYear: '5 min 15 s' },
        ],
      },
    },
    {
      title: 'Missed weekly target',
      inputs: { target: 99.95, period: 'week', downtime: 10 },
      outputs: { allowedMinutes: 5.04, remaining: -4.96, status: 'Target missed by 4 min 58 s' },
    },
  ],
  refusals: [
    { inputs: { target: 99, period: 'day', downtime: 2000 }, message: 'longer than the period' },
  ],
});

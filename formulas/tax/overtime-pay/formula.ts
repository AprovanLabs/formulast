import { check, defineFormula, f } from 'formulast';
import { amount, extra, money } from '../_shared/money';

export default defineFormula({
  title: 'Overtime pay',
  summary:
    'Calculates a week’s gross pay with weekly or daily overtime, optional double time, and nondiscretionary bonuses.',
  about:
    'Under US federal rules, covered employees earn at least one and a half times their regular rate for hours beyond 40 in a workweek. Bonuses promised for production or attendance count toward that regular rate, which raises the overtime premium. Where overtime also applies by the day, as in California after 8 hours with double time after 12, enter each day’s hours and the daily thresholds. Hours already paid as daily overtime or double time don’t count again toward the weekly thresholds. This handles one workweek at a single base rate and spreads any bonus over all hours, the federal method. Some states divide flat bonuses differently.',
  tags: [
    'overtime',
    'overtime pay',
    'time and a half',
    'double time',
    'flsa',
    'regular rate',
    'wages',
    'daily overtime',
    'how much overtime am i owed',
  ],
  equation:
    'regular rate = (base rate × hours + bonus) ÷ hours\ngross = base rate × hours + bonus + (multiplier − 1) × regular rate × overtime hours\nweekly overtime = straight hours left after daily overtime − weekly threshold',
  sources: [
    {
      title: '29 CFR Part 778, Overtime Compensation (§ 778.110, Hourly rate employee)',
      url: 'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-V/subchapter-B/part-778',
    },
    {
      title: 'California Labor Commissioner, Overtime FAQ',
      url: 'https://www.dir.ca.gov/dlse/faq_overtime.htm',
    },
  ],
  caution: 'An estimate, not legal advice. Overtime rules and exemptions vary by place and job.',
  inputs: {
    wage: amount('Base hourly rate', { max: 1e5 }),
    hours: f.optional(
      f.number({
        label: 'Hours worked this week',
        unit: 'hours',
        min: 0.25,
        max: 168,
        step: 0.5,
        help: 'Or enter hours for each day below, which replace this total.',
      }),
    ),
    dailyHours: f.list({
      label: 'Hours each day',
      of: f.number({ label: 'Hours', unit: 'hours', min: 0, max: 24 }),
      max: 7,
      default: [],
      help: 'Needed for daily overtime. Separate days with commas, such as 10, 10, 10, 10. Enter 0 for a day off.',
    }),
    threshold: f.number({
      label: 'Weekly overtime starts after',
      unit: 'hours',
      min: 0,
      max: 168,
      default: 40,
      help: 'Total hours in the workweek. For daily overtime, use the daily setting.',
    }),
    dailyAfter: f.optional(
      f.number({
        label: 'Daily overtime starts after',
        unit: 'hours',
        min: 0,
        max: 24,
        help: 'Leave blank if overtime is weekly only. California uses 8.',
      }),
    ),
    dailyDoubleAfter: f.optional(
      f.number({
        label: 'Daily double time starts after',
        unit: 'hours',
        min: 0,
        max: 24,
        help: 'California uses 12.',
      }),
    ),
    multiplier: f.number({
      label: 'Overtime multiplier',
      unit: '×',
      min: 1,
      max: 5,
      step: 0.25,
      default: 1.5,
    }),
    bonus: extra('Nondiscretionary bonus this week', { max: 1e6, advanced: true }),
    doubleAfter: f.optional(
      f.number({
        label: 'Weekly double time starts after',
        unit: 'hours',
        min: 0,
        max: 168,
        advanced: true,
      }),
    ),
    doubleMultiplier: f.number({
      label: 'Double time multiplier',
      unit: '×',
      min: 1,
      max: 5,
      step: 0.25,
      default: 2,
      advanced: true,
    }),
    seventhDay: f.boolean({
      label: 'Seventh day in a row is all overtime',
      default: false,
      advanced: true,
      help: 'As in California: when all seven days are worked, the seventh is overtime up to the daily threshold and double time after it.',
    }),
  },
  outputs: {
    gross: money('Gross pay for the week'),
    straight: money('Straight-time pay'),
    premium: money('Overtime premium'),
    counted: f.number({ label: 'Hours counted', unit: 'hours' }),
    overtimeHours: f.number({ label: 'Overtime hours', unit: 'hours' }),
    doubleHours: f.number({ label: 'Double time hours', unit: 'hours' }),
    regularRate: money('Regular rate per hour'),
    overtimeRate: money('Overtime rate per hour'),
    average: money('Average pay per hour'),
  },
  compute: (i) => {
    const { wage, threshold, multiplier, bonus, doubleAfter, doubleMultiplier } = i;
    const { dailyHours: days, dailyAfter, dailyDoubleAfter, seventhDay } = i;
    check(
      doubleAfter === null || doubleAfter >= threshold,
      'Double time must start at or after overtime.',
      'doubleAfter',
    );
    check(
      dailyAfter === null || dailyDoubleAfter === null || dailyDoubleAfter >= dailyAfter,
      'Daily double time must start at or after daily overtime.',
      'dailyDoubleAfter',
    );
    check(
      !seventhDay || dailyAfter !== null,
      'Enter a daily overtime threshold to use the seventh-day rule.',
      'dailyAfter',
    );
    const daily = days.reduce((t, d) => t + d, 0);
    if (days.length) {
      check(daily >= 0.25, 'Enter at least a quarter of an hour across the week.', 'dailyHours');
    } else {
      check(
        dailyAfter === null && dailyDoubleAfter === null,
        'Enter the hours worked each day to apply daily overtime.',
        'dailyHours',
      );
      check(i.hours !== null, 'Enter the hours worked this week.', 'hours');
    }
    const hours = days.length ? daily : (i.hours ?? 0);
    const fullWeek = seventhDay && days.length === 7 && days.every((d) => d > 0);
    let overtimeHours = 0;
    let doubleHours = 0;
    let regular = 0;
    const split = (h: number, ot: number | null, dt: number | null) => {
      const d = dt === null ? 0 : Math.max(0, h - dt);
      const o = ot === null ? 0 : Math.max(0, h - ot) - d;
      overtimeHours += o;
      doubleHours += d;
      return h - o - d;
    };
    if (days.length)
      days.forEach((d, k) => {
        regular +=
          fullWeek && k === 6 ? split(d, 0, dailyAfter) : split(d, dailyAfter, dailyDoubleAfter);
      });
    else regular = hours;
    split(regular, threshold, doubleAfter);
    const straight = wage * hours + bonus;
    const regularRate = straight / hours;
    const premium =
      regularRate * ((multiplier - 1) * overtimeHours + (doubleMultiplier - 1) * doubleHours);
    const gross = straight + premium;
    return {
      gross,
      straight,
      premium,
      counted: hours,
      overtimeHours,
      doubleHours,
      regularRate,
      overtimeRate: regularRate * multiplier,
      average: gross / hours,
    };
  },
  examples: [
    {
      title: 'A 48-hour week',
      inputs: { wage: 22, hours: 48 },
      outputs: { gross: 1144, straight: 1056, premium: 88, overtimeHours: 8, overtimeRate: 33 },
    },
    {
      title: 'Federal example: $12 for 46 hours',
      inputs: { wage: 12, hours: 46 },
      outputs: { gross: 588 },
    },
    {
      title: 'Federal example with a $46 bonus',
      inputs: { wage: 12, hours: 46, bonus: 46 },
      outputs: { regularRate: 13, gross: 637, overtimeRate: 19.5 },
    },
    {
      title: 'With weekly double time',
      inputs: { wage: 20, hours: 64, doubleAfter: 60 },
      outputs: { overtimeHours: 20, doubleHours: 4, premium: 280, gross: 1560 },
    },
    {
      title: 'California: four 10-hour days',
      inputs: {
        wage: 20,
        dailyHours: [10, 10, 10, 10],
        dailyAfter: 8,
        dailyDoubleAfter: 12,
        seventhDay: true,
      },
      outputs: { counted: 40, overtimeHours: 8, doubleHours: 0, premium: 80, gross: 880 },
    },
    {
      title: 'Daily and weekly overtime together',
      inputs: {
        wage: 20,
        dailyHours: [14, 10, 8, 8, 8, 6],
        dailyAfter: 8,
        dailyDoubleAfter: 12,
      },
      outputs: { overtimeHours: 12, doubleHours: 2, premium: 160, gross: 1240 },
    },
    {
      title: 'California: seventh day in a row',
      inputs: {
        wage: 20,
        dailyHours: [6, 6, 6, 6, 6, 6, 10],
        dailyAfter: 8,
        dailyDoubleAfter: 12,
        seventhDay: true,
      },
      outputs: { overtimeHours: 8, doubleHours: 2, gross: 1040 },
    },
  ],
  refusals: [
    { inputs: { wage: 20, hours: 50, doubleAfter: 30 }, message: 'Double time' },
    { inputs: { wage: 20, hours: 40, dailyAfter: 8 }, message: 'each day' },
    { inputs: { wage: 20 }, message: 'hours worked' },
  ],
});

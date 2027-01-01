import { check, defineFormula, f } from 'formulast';
import { amount, extra, money } from '../_shared/money';

export default defineFormula({
  title: 'How much overtime pay am I owed?',
  summary:
    'Calculates a week’s gross pay with overtime, optional double time, and nondiscretionary bonuses.',
  about:
    'Under US federal rules, covered employees earn at least one and a half times their regular rate for hours beyond 40 in a workweek. Bonuses promised for production or attendance count toward that regular rate, which raises the overtime premium. Some states and contracts add daily overtime or double time. Enter those thresholds yourself if they apply. This handles one workweek at a single base rate.',
  tags: [
    'overtime',
    'overtime pay',
    'time and a half',
    'double time',
    'flsa',
    'regular rate',
    'wages',
    'payroll',
  ],
  equation:
    'regular rate = (base rate × hours + bonus) ÷ hours\ngross = base rate × hours + bonus + (multiplier − 1) × regular rate × overtime hours',
  sources: [
    {
      title: '29 CFR Part 778, Overtime Compensation (§ 778.110, Hourly rate employee)',
      url: 'https://www.ecfr.gov/current/title-29/subtitle-B/chapter-V/subchapter-B/part-778',
    },
  ],
  caution: 'An estimate, not legal advice. Overtime rules and exemptions vary by place and job.',
  inputs: {
    wage: amount('Base hourly rate', { max: 1e5 }),
    hours: f.number({
      label: 'Hours worked this week',
      unit: 'hours',
      min: 0.25,
      max: 168,
      step: 0.5,
    }),
    threshold: f.number({
      label: 'Overtime starts after',
      unit: 'hours',
      min: 0,
      max: 168,
      default: 40,
    }),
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
        label: 'Double time starts after',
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
  },
  outputs: {
    gross: money('Gross pay for the week'),
    straight: money('Straight-time pay'),
    premium: money('Overtime premium'),
    overtimeHours: f.number({ label: 'Overtime hours', unit: 'hours' }),
    doubleHours: f.number({ label: 'Double time hours', unit: 'hours' }),
    regularRate: money('Regular rate per hour'),
    overtimeRate: money('Overtime rate per hour'),
    average: money('Average pay per hour'),
  },
  compute: ({ wage, hours, threshold, multiplier, bonus, doubleAfter, doubleMultiplier }) => {
    check(
      doubleAfter === null || doubleAfter >= threshold,
      'Double time must start at or after overtime.',
      'doubleAfter',
    );
    const straight = wage * hours + bonus;
    const regularRate = straight / hours;
    const doubleHours = doubleAfter === null ? 0 : Math.max(0, hours - doubleAfter);
    const overtimeHours = Math.max(0, hours - threshold) - doubleHours;
    const premium =
      regularRate * ((multiplier - 1) * overtimeHours + (doubleMultiplier - 1) * doubleHours);
    const gross = straight + premium;
    return {
      gross,
      straight,
      premium,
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
      title: 'With double time',
      inputs: { wage: 20, hours: 64, doubleAfter: 60 },
      outputs: { overtimeHours: 20, doubleHours: 4, premium: 280, gross: 1560 },
    },
  ],
  refusals: [{ inputs: { wage: 20, hours: 50, doubleAfter: 30 }, message: 'Double time' }],
});

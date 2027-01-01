import { defineFormula, f, sum } from 'formulast';
import { name, named, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Full-time equivalent',
  summary: 'Converts a roster of weekly hours into full-time equivalents.',
  about:
    'One full-time equivalent is the hours of one full-time worker, commonly 40 a week in the US and 35 to 37.5 elsewhere. Each row can stand for one person or for a group on the same schedule. By default hours beyond full time add to the total. Capping each person at one FTE matches budget and grant reporting that ignores overtime. Some programs set their own rule: the US Affordable Care Act, for one, divides monthly part-time hours by 120, so check the definition your report requires.',
  tags: ['fte', 'full time equivalent', 'headcount', 'part-time', 'staffing', 'how many ftes'],
  equation: 'FTE = Σ people × weekly hours ÷ full-time hours',
  caution:
    'Grant, benefit, and regulatory reports often define FTE their own way. Use the definition that applies to your report.',
  inputs: {
    roster: f.table({
      label: 'Roster',
      min: 1,
      max: 200,
      columns: {
        who: name('Person or group', { default: '' }),
        hours: f.number({ label: 'Weekly hours', unit: 'h', min: 0, max: 168 }),
        count: f.integer({ label: 'People', min: 1, max: 100000, default: 1 }),
      },
    }),
    fullTime: f.number({ label: 'Full-time week', unit: 'h', min: 1, max: 100, default: 40 }),
    cap: f.boolean({ label: 'Cap each person at 1 FTE', default: false }),
    weeks: f.number({ label: 'Paid weeks per year', min: 1, max: 53, default: 52, advanced: true }),
  },
  outputs: {
    fte: num('Full-time equivalents', 2, 'FTE'),
    headcount: f.integer({ label: 'Headcount' }),
    full: f.integer({ label: 'Full-time staff' }),
    part: f.integer({ label: 'Part-time staff' }),
    weekly: num('Total weekly hours', 1, 'h'),
    annual: num('Total annual hours', 0, 'h'),
    average: pct('Average FTE per person'),
    breakdown: f.table({
      label: 'Breakdown',
      columns: {
        who: f.text({ label: 'Person or group' }),
        each: num('FTE each', 2),
        total: num('FTE total', 2),
      },
    }),
  },
  compute: ({ roster, fullTime, cap, weeks }) => {
    const breakdown = roster.map((r, i) => {
      const raw = r.hours / fullTime;
      const each = cap ? Math.min(1, raw) : raw;
      return { who: named(r.who, i, 'Row'), each, total: each * r.count };
    });
    const fte = sum(breakdown.map((b) => b.total));
    const headcount = sum(roster.map((r) => r.count));
    const full = sum(roster.map((r) => (r.hours >= fullTime ? r.count : 0)));
    const weekly = sum(roster.map((r) => r.hours * r.count));
    return {
      fte,
      headcount,
      full,
      part: headcount - full,
      weekly,
      annual: weekly * weeks,
      average: (fte / headcount) * 100,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Clinic staff',
      inputs: {
        roster: [
          { who: 'Nurses', hours: 40, count: 6 },
          { who: 'Receptionists', hours: 24, count: 3 },
          { who: 'Weekend aides', hours: 16, count: 4 },
          { who: 'Office manager', hours: 30 },
        ],
      },
      outputs: {
        fte: 10.15,
        headcount: 14,
        full: 6,
        part: 8,
        weekly: 406,
        annual: 21112,
        average: 72.5,
      },
    },
    {
      title: 'Overtime capped on a 37.5-hour week',
      inputs: {
        roster: [
          { who: 'Lead', hours: 45 },
          { who: 'Analyst', hours: 22.5 },
        ],
        fullTime: 37.5,
        cap: true,
      },
      outputs: { fte: 1.6, weekly: 67.5, breakdown: [{ each: 1 }, { each: 0.6 }] },
    },
  ],
});

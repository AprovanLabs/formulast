import { check, defineFormula, f, mean, median, sum } from 'formulast';
import { amount, extra, money, num, pct } from '../_shared/common';

const cost = (label: string, help?: string) => extra(label, { max: 1e10, help });

export default defineFormula({
  title: 'Cost per hire',
  summary:
    'Divides internal and external recruiting costs by the number of hires and reports time to fill.',
  about:
    'Count every recruiting cost and every hire in the same period. Internal costs are what the recruiting function spends on itself, such as recruiter pay and systems. External costs go to outside parties, such as agencies, job ads, and background checks. Which side a few items fall on, such as referral awards, changes the split but not the total. Time to fill runs in calendar days from the opening of a requisition to the accepted offer. Give the first-year pay of the hires to see the recruiting cost ratio, a measure that compares across pay levels.',
  tags: [
    'cph',
    'recruiting cost',
    'time to fill',
    'recruiting cost ratio',
    'talent acquisition',
    'hiring',
    'how much does it cost to hire',
  ],
  equation:
    'cost per hire = (internal costs + external costs) ÷ hires\nrecruiting cost ratio = (internal + external costs) ÷ first-year pay of hires\ntime to fill = mean days from opening to accepted offer',
  sources: [{ title: 'ANSI/SHRM 06001.2012, Cost-Per-Hire' }],
  caution:
    'An estimate for planning. Comparisons with benchmarks hold only when both count the same costs and hires.',
  inputs: {
    hires: f.integer({ label: 'Hires in the period', min: 1, max: 1e7 }),
    staff: cost('Recruiter pay and benefits'),
    systems: cost('Recruiting systems'),
    referrals: cost('Referral awards'),
    otherInternal: cost('Other internal costs', 'Hiring manager time, compliance, and overhead.'),
    agency: cost('Agency fees'),
    ads: cost('Job ads and job boards'),
    checks: cost('Background checks and assessments'),
    otherExternal: cost('Other external costs', 'Candidate travel and recruiting events.'),
    fillDays: f.list({
      label: 'Days to fill each role',
      of: f.number({ label: 'Days', unit: 'days', min: 0, max: 3650 }),
      max: 500,
      default: [],
    }),
    firstYear: f.optional(amount('Total first-year pay of hires', { min: 1, advanced: true })),
  },
  outputs: {
    perHire: money('Cost per hire'),
    total: money('Total recruiting cost'),
    internal: money('Internal costs'),
    external: money('External costs'),
    externalShare: pct('External share'),
    ratio: f.optional(pct('Recruiting cost ratio')),
    timeToFill: f.optional(num('Average time to fill', 1, 'days')),
    medianFill: f.optional(num('Median time to fill', 1, 'days')),
    slowest: f.optional(num('Slowest fill', 0, 'days')),
  },
  compute: (i) => {
    const internal = sum([i.staff, i.systems, i.referrals, i.otherInternal]);
    const external = sum([i.agency, i.ads, i.checks, i.otherExternal]);
    const total = internal + external;
    check(total > 0, 'Enter at least one recruiting cost.', 'staff');
    const d = i.fillDays;
    return {
      perHire: total / i.hires,
      total,
      internal,
      external,
      externalShare: (external / total) * 100,
      ratio: i.firstYear === null ? null : (total / i.firstYear) * 100,
      timeToFill: d.length ? mean(d) : null,
      medianFill: d.length ? median(d) : null,
      slowest: d.length ? Math.max(...d) : null,
    };
  },
  examples: [
    {
      title: 'A quarter of hiring',
      inputs: {
        hires: 12,
        staff: 28000,
        systems: 3000,
        referrals: 4000,
        agency: 18000,
        ads: 5000,
        checks: 2000,
        fillDays: [32, 45, 28, 61, 39, 50, 41, 36],
      },
      outputs: {
        perHire: 5000,
        total: 60000,
        internal: 35000,
        external: 25000,
        timeToFill: 41.5,
        medianFill: 40,
        slowest: 61,
      },
    },
    {
      title: 'With recruiting cost ratio',
      inputs: { hires: 5, staff: 15000, ads: 3000, firstYear: 360000 },
      outputs: { perHire: 3600, ratio: 5, timeToFill: null },
    },
  ],
  refusals: [{ inputs: { hires: 3 }, message: 'at least one' }],
});

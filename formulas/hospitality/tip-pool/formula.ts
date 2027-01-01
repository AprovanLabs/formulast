import { check, defineFormula, f, sum } from 'formulast';
import { amount, money, name, named, num, pct } from '../_shared/common';

export default defineFormula({
  title: 'Tip pool',
  summary: 'Splits pooled tips among staff by hours worked and points for each role.',
  about:
    'Each person’s weight is their hours multiplied by the points for their role, and the pool is divided in proportion. Give everyone the same points for a straight split by hours. An optional share can be set aside first for another group, such as the kitchen. Amounts are rounded to the cent so that they add up exactly to the pool, with leftover cents going to the largest remainders. Who may share in a tip pool is regulated, and in the US managers and supervisors generally may not.',
  tags: [
    'tip out',
    'tip share',
    'split tips by hours',
    'gratuity pool',
    'tip points',
    'restaurant',
    'how to split tips',
  ],
  equation: 'weight = hours × points\nshare = pool × weight ÷ Σ weights',
  sources: [
    {
      title: 'US Department of Labor, Fact Sheet #15: Tipped Employees Under the FLSA',
      url: 'https://www.dol.gov/agencies/whd/fact-sheets/15-tipped-employees-flsa',
    },
  ],
  caution:
    'Tip pooling rules vary by place. Check who is allowed to take part before using this split.',
  inputs: {
    pool: amount('Total tips', { min: 0.01, max: 1e8 }),
    staff: f.table({
      label: 'Staff',
      min: 1,
      max: 100,
      columns: {
        person: name('Person'),
        role: name('Role', { default: '' }),
        hours: f.number({ label: 'Hours', unit: 'h', min: 0, max: 1000, step: 0.25 }),
        points: f.number({ label: 'Points', min: 0, max: 1000, default: 1 }),
      },
    }),
    setAside: f.percent({
      label: 'Set aside first',
      help: 'For example, a share for the kitchen.',
      min: 0,
      max: 99,
      default: 0,
    }),
  },
  outputs: {
    distributed: money('Distributed'),
    aside: f.optional(money('Set aside')),
    perPoint: money('Per point-hour'),
    perHour: money('Average per hour'),
    hours: num('Total hours', 2, 'h'),
    shares: f.table({
      label: 'Shares',
      columns: {
        person: f.text({ label: 'Person' }),
        role: f.optional(f.text({ label: 'Role' })),
        amount: money('Tips'),
        share: pct('Share'),
        hourly: f.optional(money('Per hour')),
      },
    }),
  },
  compute: ({ pool, staff, setAside }) => {
    const weights = staff.map((s) => s.hours * s.points);
    const total = sum(weights);
    check(total > 0, 'At least one person needs hours and points above zero.', 'staff');
    const cents = Math.round(pool * 100);
    const aside = Math.round((cents * setAside) / 100);
    const pot = cents - aside;
    const exact = weights.map((w) => (pot * w) / total);
    const paid = exact.map((x) => Math.floor(x));
    let left = pot - sum(paid);
    const order = exact
      .map((_, i) => i)
      .sort((a, b) => exact[b] - paid[b] - (exact[a] - paid[a]) || a - b);
    for (let k = 0; left > 0; k++, left--) paid[order[k % order.length]]++;
    const hours = sum(staff.map((s) => s.hours));
    return {
      distributed: pot / 100,
      aside: setAside > 0 ? aside / 100 : null,
      perPoint: pot / 100 / total,
      perHour: pot / 100 / hours,
      hours,
      shares: staff.map((s, i) => ({
        person: named(s.person, i, 'Person'),
        role: s.role.trim() || null,
        amount: paid[i] / 100,
        share: (weights[i] / total) * 100,
        hourly: s.hours > 0 ? paid[i] / 100 / s.hours : null,
      })),
    };
  },
  examples: [
    {
      title: 'Saturday night by role points',
      inputs: {
        pool: 1200,
        staff: [
          { person: 'Rosa', role: 'Server', hours: 8, points: 10 },
          { person: 'Theo', role: 'Server', hours: 6, points: 10 },
          { person: 'Kim', role: 'Bartender', hours: 8, points: 10 },
          { person: 'Ade', role: 'Busser', hours: 8, points: 5 },
          { person: 'Lou', role: 'Host', hours: 10, points: 4 },
        ],
      },
      outputs: {
        perPoint: 4,
        perHour: 30,
        shares: [
          { amount: 320 },
          { amount: 240 },
          { amount: 320 },
          { amount: 160 },
          { amount: 160 },
        ],
      },
    },
    {
      title: 'Even three-way split to the cent',
      inputs: {
        pool: 100,
        staff: [
          { person: 'A', hours: 5 },
          { person: 'B', hours: 5 },
          { person: 'C', hours: 5 },
        ],
      },
      outputs: { shares: [{ amount: 33.34 }, { amount: 33.33 }, { amount: 33.33 }] },
    },
    {
      title: 'A fifth set aside for the kitchen',
      inputs: {
        pool: 500,
        setAside: 20,
        staff: [
          { person: 'A', hours: 6 },
          { person: 'B', hours: 4 },
        ],
      },
      outputs: { aside: 100, distributed: 400, shares: [{ amount: 240 }, { amount: 160 }] },
    },
  ],
  refusals: [{ inputs: { pool: 100, staff: [{ person: 'A', hours: 0 }] }, message: 'above zero' }],
});

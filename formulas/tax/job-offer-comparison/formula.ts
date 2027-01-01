import { defineFormula, f } from 'formulast';
import { money, rate } from '../_shared/money';

const cash = (label: string) => f.money({ label, min: 0, max: 1e9 });

export default defineFormula({
  title: 'Which job offer is worth more?',
  summary:
    'Ranks job offers by yearly value after benefits, taxes, commuting costs, and time spent.',
  about:
    'Salary alone hides much of what a job is worth. This adds bonus to salary, takes off tax at one effective rate, adds the employer’s retirement contribution and the value you place on benefits, and subtracts commuting costs, which come out of taxed pay. Value per hour counts both working time and commuting time over the weeks you actually work. Growth prospects, stability, and enjoyment matter too and are not priced here.',
  tags: [
    'job offer comparison',
    'compare job offers',
    'total compensation',
    'salary comparison',
    'benefits',
    'commute',
    'compensation package',
    'career',
  ],
  equation:
    'cash = salary + bonus\nvalue = cash × (1 − tax rate) + salary × match + benefits − commute cost × days worked\nvalue per hour = value ÷ ((hours per week + commute hours) × weeks worked)',
  inputs: {
    offers: f.table({
      label: 'Offers',
      min: 2,
      max: 6,
      help: 'Money is per year, except commute cost, which is per office day. Commute minutes are round trip.',
      columns: {
        name: f.text({ label: 'Offer', maxLength: 30 }),
        salary: f.money({ label: 'Salary', min: 1, max: 1e9 }),
        bonus: cash('Bonus'),
        match: f.percent({ label: 'Match', min: 0, max: 50 }),
        benefits: cash('Benefits'),
        hours: f.number({ label: 'Hrs/week', min: 1, max: 120 }),
        daysOff: f.number({ label: 'Days off', min: 0, max: 200 }),
        officeDays: f.number({ label: 'Office days/wk', min: 0, max: 7 }),
        commuteCost: f.money({ label: 'Commute $/day', min: 0, max: 1e5 }),
        commuteMinutes: f.number({ label: 'Commute min', min: 0, max: 600 }),
      },
    }),
    taxRate: rate('Effective tax rate on cash pay', { max: 80, step: 1, default: 25 }),
  },
  outputs: {
    best: f.text({ label: 'Highest yearly value' }),
    lead: money('Lead over the next offer'),
    bestHourly: f.text({ label: 'Best value per hour' }),
    ranked: f.table({
      label: 'Offers ranked',
      columns: {
        name: f.text({ label: 'Offer' }),
        value: money('Yearly value'),
        perHour: money('Per hour'),
        package: money('Total package'),
        commute: money('Commute cost'),
        commuteHours: f.number({ label: 'Commute hours', decimals: 0 }),
      },
    }),
  },
  compute: ({ offers, taxRate }) => {
    const ranked = offers
      .map((o, i) => {
        const weeks = 52 - o.daysOff / 5;
        const trips = o.officeDays * weeks;
        const gross = o.salary + o.bonus;
        const perks = (o.salary * o.match) / 100 + o.benefits;
        const commute = trips * o.commuteCost;
        const commuteHours = (trips * o.commuteMinutes) / 60;
        const value = gross * (1 - taxRate / 100) + perks - commute;
        return {
          i,
          row: {
            name: o.name.trim() || `Offer ${i + 1}`,
            value,
            perHour: value / (o.hours * weeks + commuteHours),
            package: gross + perks,
            commute,
            commuteHours,
          },
        };
      })
      .sort((a, b) => b.row.value - a.row.value || a.i - b.i)
      .map((x) => x.row);
    const top = ranked.reduce((a, b) => (b.perHour > a.perHour ? b : a));
    return {
      best: ranked[0].name,
      lead: ranked[0].value - ranked[1].value,
      bestHourly: top.name,
      ranked,
    };
  },
  examples: [
    {
      title: 'Higher pay downtown or remote work',
      inputs: {
        offers: [
          {
            name: 'Downtown firm',
            salary: 110000,
            bonus: 10000,
            match: 4,
            benefits: 8000,
            hours: 45,
            daysOff: 20,
            officeDays: 5,
            commuteCost: 20,
            commuteMinutes: 90,
          },
          {
            name: 'Remote company',
            salary: 105000,
            bonus: 5000,
            match: 5,
            benefits: 7000,
            hours: 40,
            daysOff: 25,
            officeDays: 0,
            commuteCost: 0,
            commuteMinutes: 0,
          },
        ],
      },
      outputs: {
        best: 'Downtown firm',
        lead: 2850,
        bestHourly: 'Remote company',
        ranked: [
          { value: 97600, package: 132400, commute: 4800, commuteHours: 360, perHour: 38.7302 },
          { value: 94750, package: 122250, perHour: 50.3989 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Salary only, before tax',
      inputs: {
        taxRate: 0,
        offers: [
          {
            name: 'A',
            salary: 52000,
            bonus: 0,
            match: 0,
            benefits: 0,
            hours: 40,
            daysOff: 0,
            officeDays: 0,
            commuteCost: 0,
            commuteMinutes: 0,
          },
          {
            name: 'B',
            salary: 62400,
            bonus: 0,
            match: 0,
            benefits: 0,
            hours: 40,
            daysOff: 0,
            officeDays: 0,
            commuteCost: 0,
            commuteMinutes: 0,
          },
        ],
      },
      outputs: { best: 'B', lead: 10400, ranked: [{ perHour: 30 }, { perHour: 25 }] },
    },
  ],
});

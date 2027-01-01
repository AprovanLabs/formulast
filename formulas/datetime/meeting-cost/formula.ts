import { defineFormula, f, sum } from 'formulast';

const PER_YEAR = { once: 1, daily: 0, weekly: 0, biweekly: 0, monthly: 12, quarterly: 4 };

export default defineFormula({
  title: 'Meeting cost',
  summary: 'Prices a meeting from the time and pay of its attendees, per session and over a year.',
  about:
    'Group attendees by their approximate annual salary. Hourly cost is salary divided by working hours in a year, raised by an overhead percentage for benefits, payroll taxes, and office costs. For a recurring meeting the yearly total shows what the habit costs. It measures the cost of time only and says nothing about whether the meeting is worth it.',
  tags: [
    'cost of meetings',
    'recurring meeting',
    'person hours',
    'productivity',
    'standup',
    'time is money',
    'how much does a meeting cost',
  ],
  equation:
    'hourly cost = salary × (1 + overhead) ÷ working hours per year\nmeeting cost = Σ attendees × hourly cost × hours',
  inputs: {
    attendees: f.table({
      label: 'Attendees',
      min: 1,
      max: 30,
      columns: {
        group: f.text({ label: 'Group', maxLength: 40, default: '' }),
        people: f.integer({ label: 'People', min: 1, max: 10000 }),
        salary: f.money({ label: 'Annual salary', min: 0, max: 1e8 }),
      },
    }),
    minutes: f.number({ label: 'Length', unit: 'min', min: 1, max: 1440 }),
    frequency: f.choice({
      label: 'How often',
      default: 'weekly',
      options: {
        once: 'Once',
        daily: 'Every workday',
        weekly: 'Weekly',
        biweekly: 'Every two weeks',
        monthly: 'Monthly',
        quarterly: 'Quarterly',
      },
    }),
    overhead: f.percent({ label: 'Overhead on salary', min: 0, max: 300, default: 25 }),
    hoursPerYear: f.number({
      label: 'Working hours per year',
      unit: 'h',
      min: 500,
      max: 4000,
      default: 2080,
      advanced: true,
    }),
    weeksPerYear: f.integer({
      label: 'Meeting weeks per year',
      when: { frequency: ['daily', 'weekly', 'biweekly'] },
      min: 1,
      max: 52,
      default: 48,
      advanced: true,
    }),
  },
  outputs: {
    cost: f.money({ label: 'Cost per meeting' }),
    yearly: f.money({ label: 'Cost per year' }),
    perMinute: f.money({ label: 'Cost per minute' }),
    personHours: f.number({ label: 'Person-hours per meeting', unit: 'h', decimals: 1 }),
    yearlyHours: f.number({ label: 'Person-hours per year', unit: 'h', decimals: 0 }),
    headcount: f.integer({ label: 'Attendees' }),
    sessions: f.number({ label: 'Meetings per year' }),
  },
  compute: ({ attendees, minutes, frequency, overhead, hoursPerYear, weeksPerYear }) => {
    const hourly =
      (sum(attendees.map((a) => a.people * a.salary)) * (1 + overhead / 100)) / hoursPerYear;
    const headcount = sum(attendees.map((a) => a.people));
    const sessions =
      frequency === 'daily'
        ? weeksPerYear * 5
        : frequency === 'weekly'
          ? weeksPerYear
          : frequency === 'biweekly'
            ? weeksPerYear / 2
            : PER_YEAR[frequency];
    const cost = (hourly * minutes) / 60;
    const personHours = (headcount * minutes) / 60;
    return {
      cost,
      yearly: cost * sessions,
      perMinute: hourly / 60,
      personHours,
      yearlyHours: personHours * sessions,
      headcount,
      sessions,
    };
  },
  examples: [
    {
      title: 'Weekly team sync',
      inputs: {
        minutes: 60,
        attendees: [
          { group: 'Engineers', people: 6, salary: 104000 },
          { group: 'Manager', people: 1, salary: 166400 },
        ],
      },
      // (624000 + 166400) * 1.25 / 2080 = 475
      outputs: { cost: 475, yearly: 22800, headcount: 7, yearlyHours: 336 },
    },
    {
      title: 'Daily standup, no overhead',
      inputs: {
        minutes: 15,
        frequency: 'daily',
        overhead: 0,
        hoursPerYear: 2000,
        weeksPerYear: 50,
        attendees: [{ group: 'Team', people: 5, salary: 80000 }],
      },
      outputs: { cost: 50, yearly: 12500, personHours: 1.25 },
    },
    {
      title: 'Monthly review',
      inputs: {
        minutes: 30,
        frequency: 'monthly',
        overhead: 0,
        hoursPerYear: 2000,
        attendees: [{ people: 4, salary: 100000 }],
      },
      outputs: { cost: 100, sessions: 12, yearly: 1200 },
    },
  ],
});

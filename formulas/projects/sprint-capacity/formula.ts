import { check, defineFormula, f, sum } from 'formulast';
import { name, named, num } from '../_shared/common';

const TEAM = [
  { person: 'Ana', off: 0, allocation: 100 },
  { person: 'Ben', off: 2, allocation: 100 },
  { person: 'Chen', off: 0, allocation: 50 },
  { person: 'Dara', off: 1, allocation: 100 },
];

export default defineFormula({
  title: 'Sprint capacity',
  summary:
    'Works out how many hours or story points a team can take on in a sprint after leave, meetings, and unplanned work.',
  about:
    'Each person’s working days in the sprint, less their time off, are multiplied by their hours per day and the share of their time given to this team. Meetings and ceremonies come off each day worked, and the focus factor then holds back time for interruptions and support. Story points scale the team’s usual velocity by how available the team is compared with a sprint in which everyone works every day at their listed allocation. Velocity already reflects standing part-time shares, everyday meetings, and interruptions, so those aren’t deducted again. If the roster has changed since velocity was measured, adjust velocity to match the people listed. If velocity was measured over sprints that also had leave, the points figure will be a little cautious.',
  tags: [
    'sprint planning',
    'team capacity',
    'velocity',
    'story points',
    'focus factor',
    'agile',
    'scrum',
    'how much can we commit to',
  ],
  equation:
    'days = (sprint days − holidays − days off) × allocation\nhours = days × (hours per day − meetings per day) × focus factor\npoints = velocity × days ÷ usual days\nusual days = sprint days × Σ allocation',
  sources: [{ title: 'Henrik Kniberg, Scrum and XP from the Trenches (2007)' }],
  headline: { basis: { points: 'points' } },
  inputs: {
    basis: f.choice({
      label: 'Plan in',
      options: { hours: 'Hours', points: 'Story points' },
      default: 'hours',
    }),
    team: f.table({
      label: 'Team',
      min: 1,
      max: 60,
      columns: {
        person: name('Person'),
        off: f.number({ label: 'Days off', min: 0, max: 60, step: 0.5, default: 0 }),
        allocation: f.percent({ label: 'Allocation', min: 0, max: 100, default: 100 }),
      },
    }),
    days: f.number({ label: 'Working days in sprint', unit: 'days', min: 1, max: 60, default: 10 }),
    holidays: f.number({
      label: 'Holidays for everyone',
      unit: 'days',
      min: 0,
      max: 60,
      default: 0,
    }),
    perDay: f.number({
      label: 'Hours per day',
      unit: 'h',
      min: 1,
      max: 24,
      default: 8,
      when: { basis: 'hours' },
    }),
    meetings: f.number({
      label: 'Meetings per day',
      unit: 'h',
      min: 0,
      max: 24,
      step: 0.25,
      default: 1,
      when: { basis: 'hours' },
    }),
    focus: f.percent({
      label: 'Focus factor',
      help: 'Share of the remaining time that goes to sprint work.',
      min: 0,
      max: 100,
      default: 80,
      when: { basis: 'hours' },
    }),
    velocity: f.optional(
      f.number({
        label: 'Usual velocity',
        unit: 'points',
        help: 'Average points this team finishes in a full sprint.',
        min: 0,
        max: 1e5,
        when: { basis: 'points' },
      }),
    ),
  },
  outputs: {
    capacity: f.optional(num('Sprint capacity', 1, 'h')),
    points: f.optional(num('Sprint capacity', 1, 'points')),
    available: num('Available person-days', 1, 'days'),
    availability: f.percent({
      label: 'Availability',
      decimals: 1,
      follows: {
        basis: {
          hours: { help: 'Compared with everyone listed working full time every day.' },
          points: {
            help: 'Compared with everyone listed working every day at their listed allocation.',
          },
        },
      },
    }),
    gross: f.optional(num('Hours before deductions', 1, 'h')),
    inMeetings: f.optional(num('Lost to meetings', 1, 'h')),
    unplanned: f.optional(num('Held for unplanned work', 1, 'h')),
    people: f.table({
      label: 'By person',
      columns: {
        person: f.text({ label: 'Person' }),
        days: num('Days', 1),
        hours: f.optional(num('Hours', 1)),
        points: f.optional(num('Points', 1)),
      },
    }),
  },
  compute: ({ basis, team, days, holidays, perDay, meetings, focus, velocity }) => {
    check(holidays <= days, 'Holidays can’t exceed the working days in the sprint.', 'holidays');
    const byHours = basis === 'hours';
    check(!byHours || meetings <= perDay, 'Meetings can’t exceed the hours in a day.', 'meetings');
    check(byHours || velocity !== null, 'Enter the team’s usual velocity.', 'velocity');
    const open = days - holidays;
    const full = byHours ? team.length * days : sum(team.map((t) => (days * t.allocation) / 100));
    check(full > 0, 'Give at least one person some allocation to this team.', 'team');
    const net = (perDay - meetings) * (focus / 100);
    const rate = (velocity ?? 0) / full;
    const rows = team.map((t, i) => {
      const person = named(t.person, i, 'Person');
      check(t.off <= open, `${person} has more days off than the sprint has working days.`, 'team');
      return { person, d: (open - t.off) * (t.allocation / 100) };
    });
    const available = sum(rows.map((r) => r.d));
    const h = (x: number) => (byHours ? x : null);
    return {
      capacity: h(available * net),
      points: byHours ? null : available * rate,
      available,
      availability: (available / full) * 100,
      gross: h(available * perDay),
      inMeetings: h(available * meetings),
      unplanned: h(available * (perDay - meetings) * (1 - focus / 100)),
      people: rows.map((r) => ({
        person: r.person,
        days: r.d,
        hours: h(r.d * net),
        points: byHours ? null : r.d * rate,
      })),
    };
  },
  examples: [
    {
      title: 'Two-week sprint in hours',
      inputs: { team: TEAM },
      outputs: {
        capacity: 179.2,
        available: 32,
        availability: 80,
        gross: 256,
        inMeetings: 32,
        unplanned: 44.8,
      },
    },
    {
      title: 'Same team in story points',
      inputs: { basis: 'points', team: TEAM, velocity: 40 },
      // 40 points over 35 usual person-days.
      outputs: {
        points: 36.571429,
        availability: 91.428571,
        capacity: null,
        people: [
          { points: 11.428571 },
          { points: 9.142857 },
          { points: 5.714286 },
          { points: 10.285714 },
        ],
      },
    },
    {
      title: 'Part-time team with nobody away',
      inputs: {
        basis: 'points',
        team: [
          { person: 'Gus' },
          { person: 'Hana', allocation: 50 },
          { person: 'Ivo', allocation: 50 },
        ],
        velocity: 30,
      },
      outputs: { points: 30, availability: 100 },
    },
    {
      title: 'Sprint with a public holiday',
      inputs: {
        team: [{ person: 'Eli' }, { person: 'Fay', off: 0.5 }],
        days: 5,
        holidays: 1,
        perDay: 7.5,
        meetings: 0.5,
        focus: 70,
      },
      outputs: { capacity: 36.75, available: 7.5 },
    },
  ],
  refusals: [
    { inputs: { team: [{ person: 'Ana', off: 12 }] }, message: 'more days off' },
    { inputs: { basis: 'points', team: TEAM }, message: 'usual velocity' },
    {
      inputs: { basis: 'points', team: [{ person: 'Ana', allocation: 0 }], velocity: 10 },
      message: 'some allocation',
    },
  ],
});

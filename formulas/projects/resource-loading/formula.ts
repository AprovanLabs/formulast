import { check, defineFormula, f, sum } from 'formulast';
import { name, num, pct } from '../_shared/common';

const WEEKS = 52;
const week = (label: string) => f.integer({ label, min: 1, max: WEEKS });
const h = (label: string) => num(label, 1, 'h');

const PLAN = [
  { person: 'Priya', task: 'Website redesign', from: 1, to: 6, hours: 24 },
  { person: 'Priya', task: 'Support rota', from: 1, to: 8, hours: 8 },
  { person: 'Priya', task: 'Launch campaign', from: 5, to: 7, hours: 16 },
  { person: 'Luis', task: 'Website redesign', from: 2, to: 8, hours: 30 },
  { person: 'Luis', task: 'Data cleanup', from: 3, to: 4, hours: 14 },
  { person: 'Grace', task: 'Launch campaign', from: 4, to: 8, hours: 18 },
];

export default defineFormula({
  title: 'Resource loading',
  summary:
    'Adds up the hours assigned to each person week by week and flags where they exceed capacity.',
  about:
    'Enter one row per assignment: who does it, the first and last week, and the hours it takes each week. Rows for the same person are added together. Anyone not listed under individual capacity gets the standard weekly capacity, and listing someone with no assignments shows them as free. The window runs from week 1 to the last assigned week. Spare hours on one person can’t always cover an overload on another, so overloads are reported separately from the team total. For a week of leave, add a row for the hours it takes away. The list of overloads stops at 200 entries.',
  tags: [
    'resource allocation',
    'capacity planning',
    'workload',
    'overallocation',
    'resource histogram',
    'staffing',
    'who is overbooked',
  ],
  equation:
    'load = Σ hours assigned in the week\noverload = max(0, load − capacity)\nutilization = Σ load ÷ Σ capacity',
  chart: {
    type: 'bar',
    table: 'weekly',
    x: 'week',
    y: ['load', 'capacity'],
    title: 'Team load by week',
  },
  inputs: {
    assignments: f.table({
      label: 'Assignments',
      min: 1,
      max: 150,
      columns: {
        person: name('Person'),
        task: name('Task', { default: '' }),
        from: week('First week'),
        to: f.optional(
          f.integer({ label: 'Last week', min: 1, max: WEEKS, help: 'Blank means one week.' }),
        ),
        hours: f.number({ label: 'Hours per week', unit: 'h', min: 0, max: 168 }),
      },
    }),
    capacity: f.number({
      label: 'Standard weekly capacity',
      unit: 'h',
      min: 0,
      max: 168,
      default: 40,
    }),
    people: f.table({
      label: 'Individual capacity',
      max: 60,
      default: [],
      columns: {
        person: name('Person'),
        capacity: f.number({ label: 'Hours per week', unit: 'h', min: 0, max: 168 }),
      },
    }),
  },
  outputs: {
    overloads: f.integer({ label: 'Overloaded person-weeks' }),
    excess: h('Hours over capacity'),
    utilization: f.optional(pct('Team utilization')),
    assigned: h('Hours assigned'),
    spare: h('Unused hours'),
    conflicts: f.table({
      label: 'Overloads',
      max: 200,
      columns: {
        person: f.text({ label: 'Person' }),
        weeks: f.text({ label: 'Weeks' }),
        load: h('Load per week'),
        over: h('Over by'),
        tasks: f.text({ label: 'Tasks', maxLength: 400 }),
      },
    }),
    summary: f.table({
      label: 'By person',
      max: 250,
      columns: {
        person: f.text({ label: 'Person' }),
        load: h('Assigned'),
        peak: h('Busiest week'),
        utilization: f.optional(pct('Utilization', 0)),
        over: f.integer({ label: 'Weeks over' }),
      },
    }),
    weekly: f.table({
      label: 'By week',
      columns: {
        week: f.integer({ label: 'Week' }),
        load: h('Load'),
        capacity: h('Capacity'),
        over: f.integer({ label: 'People over' }),
      },
    }),
  },
  compute: ({ assignments, capacity, people }) => {
    const last = Math.max(...assignments.map((a) => a.to ?? a.from));
    type Person = { person: string; cap: number; load: number[]; tasks: string[] };
    const roster = new Map<string, Person>();
    const get = (raw: string) => {
      const person = raw.trim();
      check(person, 'Every row needs a person’s name.');
      const k = person.toLowerCase();
      let p = roster.get(k);
      if (!p) {
        p = {
          person,
          cap: capacity,
          load: new Array(last).fill(0),
          tasks: new Array(last).fill(''),
        };
        roster.set(k, p);
      }
      return p;
    };
    for (const r of people) {
      check(
        !roster.has(r.person.trim().toLowerCase()),
        `${r.person.trim()} has capacity listed twice.`,
        'people',
      );
      get(r.person).cap = r.capacity;
    }
    for (const a of assignments) {
      const to = a.to ?? a.from;
      check(
        to >= a.from,
        `${a.person.trim()}: the last week comes before the first.`,
        'assignments',
      );
      const p = get(a.person);
      const task = a.task.trim();
      for (let w = a.from - 1; w < to; w++) {
        p.load[w] += a.hours;
        const had = p.tasks[w];
        if (task && a.hours > 0 && had.length <= 200) {
          const next = had ? `${had}, ${task}` : task;
          p.tasks[w] = next.length > 200 ? `${next.slice(0, 200)}…` : next;
        }
      }
    }
    const all = [...roster.values()];
    const conflicts: {
      person: string;
      weeks: string;
      load: number;
      over: number;
      tasks: string;
    }[] = [];
    let overloads = 0;
    let excess = 0;
    let spare = 0;
    const isOver = (p: Person, w: number) => p.load[w] > p.cap + 1e-9;
    const summary = all.map((p) => {
      let over = 0;
      for (let w = 0; w < last; w++) {
        if (!isOver(p, w)) {
          spare += Math.max(0, p.cap - p.load[w]);
          continue;
        }
        const start = w;
        const tasks = p.tasks[w];
        while (w + 1 < last && p.load[w + 1] === p.load[start] && p.tasks[w + 1] === tasks) w++;
        const run = w - start + 1;
        over += run;
        excess += run * (p.load[w] - p.cap);
        conflicts.push({
          person: p.person,
          weeks: run === 1 ? String(w + 1) : `${start + 1}–${w + 1}`,
          load: p.load[w],
          over: p.load[w] - p.cap,
          tasks,
        });
      }
      overloads += over;
      const load = sum(p.load);
      return {
        person: p.person,
        load,
        peak: Math.max(...p.load),
        utilization: p.cap > 0 ? (load / (p.cap * last)) * 100 : null,
        over,
      };
    });
    const cap = sum(all.map((p) => p.cap));
    const assigned = sum(summary.map((s) => s.load));
    return {
      overloads,
      excess,
      utilization: cap > 0 ? (assigned / (cap * last)) * 100 : null,
      assigned,
      spare,
      conflicts: conflicts.slice(0, 200),
      summary,
      weekly: Array.from({ length: last }, (_, w) => ({
        week: w + 1,
        load: sum(all.map((p) => p.load[w])),
        capacity: cap,
        over: all.filter((p) => isOver(p, w)).length,
      })),
    };
  },
  examples: [
    {
      title: 'Agency team over eight weeks',
      inputs: { assignments: PLAN, people: [{ person: 'Grace', capacity: 24 }] },
      // Priya 144+64+48=256, Luis 210+28=238, Grace 90. Total 584 of 832.
      outputs: {
        overloads: 4,
        excess: 24,
        assigned: 584,
        utilization: 70.192308,
        spare: 272,
        conflicts: [
          { person: 'Priya', weeks: '5–6', load: 48, over: 8 },
          { person: 'Luis', weeks: '3–4', load: 44, over: 4 },
        ],
      },
    },
    {
      title: 'Everyone within capacity',
      inputs: {
        assignments: [
          { person: 'Kai', from: 1, to: 2, hours: 20 },
          { person: 'kai', from: 2, hours: 20 },
        ],
      },
      outputs: {
        overloads: 0,
        conflicts: [],
        utilization: 75,
        weekly: [{ load: 20 }, { load: 40 }],
      },
    },
  ],
  refusals: [
    {
      inputs: { assignments: [{ person: 'Kai', from: 3, to: 2, hours: 5 }] },
      message: 'before the first',
    },
  ],
});

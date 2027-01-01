import { check, dayNumber, defineFormula, f } from 'formulast';
import { dateAt, ics } from 'formulast/lib/clock';
import { clip, daysOffInput, network, weekInput, workCalendar } from './network';

const MOST = 60;
// Backslashes double in length inside a calendar file.
const long = (i: number) => `T${i}`.padEnd(40, '\\');
const task = (name: string, days: number, after = '') => ({ task: name, days, after });

export default defineFormula({
  title: 'Critical path',
  summary:
    'Finds the critical path, early and late dates, and float of a task network over working days.',
  about:
    'List each task with its length in working days and the tasks that must finish before it starts. A length of 0 makes a milestone, dated on the day the work before it ends. Total float is how far a task can slip before the project finish moves; free float is how far before the next task moves. Tasks on the critical path have no float. Late dates are counted back from the earliest possible finish, and a deadline only measures the margin left. Every link is finish-to-start and any number of tasks can run at once. A start on a day off moves to the next working day.',
  tags: [
    'cpm',
    'gantt chart',
    'project schedule',
    'slack',
    'total float',
    'free float',
    'early start late finish',
    'when will my project finish',
    'which tasks are critical',
  ],
  equation:
    'ES = max EF of predecessors\nEF = ES + duration\nLF = min LS of successors, or project finish\nLS = LF − duration\nTotal float = LS − ES\nFree float = min ES of successors − EF',
  sources: [
    {
      title:
        'Hendrickson, Project Management for Construction, ch. 10: Fundamental Scheduling Procedures',
      url: 'https://www.cmu.edu/cee/projects/PMbook/10_Fundamental_Scheduling_Procedures.html',
    },
    {
      title: 'Kelley and Walker, Critical-Path Planning and Scheduling (1959)',
      url: 'https://doi.org/10.1145/1460299.1460318',
    },
  ],
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      help: 'Use 0 days for a milestone. Under After, list the tasks that must finish first, separated by commas.',
      min: 1,
      max: MOST,
      columns: {
        task: f.text({ label: 'Task', maxLength: 40 }),
        days: f.integer({ label: 'Working days', min: 0, max: 500 }),
        after: f.text({ label: 'After', maxLength: 300, default: '' }),
      },
    }),
    start: f.date({ label: 'Project start' }),
    deadline: f.optional(f.date({ label: 'Deadline' })),
    week: weekInput(),
    holidays: daysOffInput(),
  },
  outputs: {
    finish: f.date({ label: 'Project finish' }),
    duration: f.integer({ label: 'Duration', unit: 'working days' }),
    margin: f.optional(
      f.integer({
        label: 'Margin before deadline',
        unit: 'working days',
        help: 'Negative when the project finishes after the deadline.',
      }),
    ),
    criticalCount: f.integer({ label: 'Critical tasks' }),
    pathCount: f.integer({
      label: 'Critical paths',
      help: 'Distinct chains of tasks that each set the finish date.',
    }),
    criticalPath: f.text({ label: 'Critical path', maxLength: 3000 }),
    firstDay: f.hidden(f.date({ label: 'First working day' })),
    schedule: f.table({
      label: 'Schedule',
      columns: {
        task: f.text({ label: 'Task' }),
        days: f.integer({ label: 'Days' }),
        earlyStart: f.date({ label: 'Early start' }),
        earlyFinish: f.date({ label: 'Early finish' }),
        lateStart: f.date({ label: 'Late start' }),
        lateFinish: f.date({ label: 'Late finish' }),
        totalFloat: f.integer({ label: 'Total float' }),
        freeFloat: f.integer({ label: 'Free float' }),
        critical: f.boolean({ label: 'Critical' }),
      },
    }),
    offsets: f.hidden(
      f.table({
        label: 'Offsets in working days',
        columns: {
          task: f.text({ label: 'Task' }),
          after: f.text({ label: 'After', maxLength: 400 }),
          es: f.integer({ label: 'ES' }),
          ef: f.integer({ label: 'EF' }),
          ls: f.integer({ label: 'LS' }),
          lf: f.integer({ label: 'LF' }),
          milestone: f.boolean({ label: 'Milestone' }),
        },
      }),
    ),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  compute: ({ tasks, start, deadline, week, holidays }) => {
    const { names, before, after, order } = network(
      tasks.map((t) => t.task),
      tasks.map((t) => t.after),
      'tasks',
    );
    const n = names.length;
    const d = tasks.map((t) => t.days);
    const es = new Array<number>(n).fill(0);
    const ef = new Array<number>(n).fill(0);
    const ls = new Array<number>(n).fill(0);
    const lf = new Array<number>(n).fill(0);
    let total = 0;
    for (const i of order) {
      for (const p of before[i]) es[i] = Math.max(es[i], ef[p]);
      ef[i] = es[i] + d[i];
      total = Math.max(total, ef[i]);
    }
    check(total <= 2500, 'Keep the project under 2,500 working days.', 'tasks');
    for (let k = n - 1; k >= 0; k--) {
      const i = order[k];
      lf[i] = total;
      for (const s of after[i]) lf[i] = Math.min(lf[i], ls[s]);
      ls[i] = lf[i] - d[i];
    }
    const crit = (i: number) => ls[i] === es[i];
    const drives = (p: number, s: number) => crit(p) && crit(s) && ef[p] === es[s];

    // Count critical chains and follow the first.
    const chains = new Array<number>(n).fill(0);
    let pathCount = 0;
    let end = -1;
    for (const i of order) {
      if (!crit(i)) continue;
      for (const p of before[i]) if (drives(p, i)) chains[i] += chains[p];
      chains[i] = Math.min(1e9, chains[i] || 1);
      if (!after[i].some((s) => drives(i, s))) {
        pathCount = Math.min(1e9, pathCount + chains[i]);
        if (end < 0) end = i;
      }
    }
    const path = [end];
    for (;;) {
      const p = before[path[path.length - 1]].find((q) => drives(q, path[path.length - 1]));
      if (p === undefined) break;
      path.push(p);
    }
    path.reverse();

    const cal = workCalendar(start, week, holidays, 'start');
    const date = (i: number) => dateAt(cal.day(i), 'start');
    const endDate = (t: number) => date(Math.max(0, t - 1));
    const startDate = (t: number, len: number) => (len ? date(t) : endDate(t));

    let margin: number | null = null;
    if (deadline !== null) {
      const gap = dayNumber(deadline) - dayNumber(start);
      check(gap >= 0, 'The deadline must be on or after the project start.', 'deadline');
      check(gap <= 7300, 'Pick a deadline within 20 years of the start.', 'deadline');
      margin = cal.through(deadline) - total;
    }

    const schedule = names.map((name, i) => {
      let next = total;
      for (const s of after[i]) next = Math.min(next, es[s]);
      return {
        task: name,
        days: d[i],
        earlyStart: startDate(es[i], d[i]),
        earlyFinish: endDate(ef[i]),
        lateStart: startDate(ls[i], d[i]),
        lateFinish: endDate(lf[i]),
        totalFloat: ls[i] - es[i],
        freeFloat: next - ef[i],
        critical: crit(i),
      };
    });

    return {
      finish: endDate(total),
      duration: total,
      margin,
      criticalCount: schedule.filter((r) => r.critical).length,
      pathCount,
      criticalPath: clip(path.map((i) => names[i]).join(' → '), 3000),
      firstDay: date(0),
      schedule,
      offsets: names.map((name, i) => ({
        task: name,
        after: clip(before[i].map((p) => names[p]).join(', '), 400),
        es: es[i],
        ef: ef[i],
        ls: ls[i],
        lf: lf[i],
        milestone: d[i] === 0,
      })),
      calendar: ics(
        schedule.map((r) => ({
          title: r.days ? r.task : `Milestone: ${r.task}`,
          start: r.earlyStart,
          end: dateAt(dayNumber(r.earlyFinish) + 1, 'start'),
          description: r.critical
            ? 'On the critical path'
            : `Total float ${r.totalFloat} d, free float ${r.freeFloat} d. Latest finish ${r.lateFinish}.`,
        })),
        { name: 'Project schedule' },
      ),
    };
  },
  checks: {
    'Float is consistent': (o) =>
      o.schedule.every((r) => r.freeFloat >= 0 && r.freeFloat <= r.totalFloat),
    'Tasks wait for their predecessors': (o, i) => {
      const { before } = network(
        i.tasks.map((t) => t.task),
        i.tasks.map((t) => t.after),
        'tasks',
      );
      return o.offsets.every((r, k) =>
        before[k].every((p) => o.offsets[p].ef <= r.es && o.offsets[p].lf <= r.ls),
      );
    },
    'Some task is critical': (o) => o.criticalCount > 0 && o.pathCount > 0,
  },
  probes: [
    {
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(long(i), 40, i > 5 ? [1, 2, 3, 4, 5].map((j) => long(i - j)).join(',') : ''),
      ),
      week: 'monFri',
      deadline: '2040-01-01',
    },
    {
      tasks: Array.from({ length: MOST }, (_, i) => task(`T${i}`, i ? 1 : 60)),
    },
  ],
  examples: [
    {
      title: 'Website relaunch',
      inputs: {
        start: '2027-05-17',
        deadline: '2027-07-02',
        holidays: ['2027-05-31'],
        tasks: [
          task('Kickoff', 0),
          task('Content audit', 3, 'Kickoff'),
          task('Wireframes', 4, 'Kickoff'),
          task('Copywriting', 6, 'Content audit'),
          task('Visual design', 5, 'Wireframes'),
          task('Design sign-off', 0, 'Visual design'),
          task('Build pages', 10, 'Design sign-off'),
          task('Photography', 4, 'Content audit'),
          task('Load content', 3, 'Build pages, Copywriting, Photography'),
          task('Testing', 3, 'Load content'),
          task('Launch', 0, 'Testing'),
        ],
      },
      outputs: {
        finish: '2027-06-21',
        duration: 25,
        margin: 9,
        criticalCount: 8,
        pathCount: 1,
        criticalPath:
          'Kickoff → Wireframes → Visual design → Design sign-off → Build pages → Load content → Testing → Launch',
        schedule: [
          { earlyStart: '2027-05-17', earlyFinish: '2027-05-17' },
          {
            earlyStart: '2027-05-17',
            earlyFinish: '2027-05-19',
            lateStart: '2027-06-01',
            lateFinish: '2027-06-03',
            totalFloat: 10,
            freeFloat: 0,
          },
          { earlyFinish: '2027-05-20', totalFloat: 0 },
          {
            earlyStart: '2027-05-20',
            earlyFinish: '2027-05-27',
            lateStart: '2027-06-04',
            totalFloat: 10,
            freeFloat: 10,
          },
          { earlyStart: '2027-05-21', earlyFinish: '2027-05-27' },
          { earlyStart: '2027-05-27', earlyFinish: '2027-05-27' },
          { earlyStart: '2027-05-28', earlyFinish: '2027-06-11' },
          {
            earlyFinish: '2027-05-25',
            lateStart: '2027-06-08',
            lateFinish: '2027-06-11',
            totalFloat: 12,
            freeFloat: 12,
          },
          { earlyStart: '2027-06-14', earlyFinish: '2027-06-16' },
          { earlyStart: '2027-06-17', earlyFinish: '2027-06-21' },
          { earlyStart: '2027-06-21', critical: true },
        ],
      },
    },
    {
      title: 'Textbook: seven-activity product',
      inputs: {
        start: '2027-03-01',
        deadline: '2027-04-09',
        tasks: [
          task('Preliminary design', 6),
          task('Design review', 1, 'Preliminary design'),
          task('Contract negotiation', 8),
          task('Prepare plant', 5, 'Contract negotiation'),
          task('Final design', 9, 'Design review, Contract negotiation'),
          task('Fabrication', 12, 'Prepare plant, Final design'),
          task('Shipment', 3, 'Fabrication'),
        ],
      },
      outputs: {
        duration: 32,
        finish: '2027-04-13',
        margin: -2,
        criticalPath: 'Contract negotiation → Final design → Fabrication → Shipment',
        offsets: [
          { es: 0, ls: 1 },
          { es: 6, ls: 7 },
          { es: 0, ls: 0 },
          { es: 8, ls: 12 },
          { es: 8, ls: 8 },
          { es: 17, ls: 17 },
          { es: 29, ls: 29 },
        ],
        schedule: [
          { totalFloat: 1, freeFloat: 0 },
          { totalFloat: 1, freeFloat: 1 },
          { totalFloat: 0, freeFloat: 0 },
          { totalFloat: 4, freeFloat: 4, lateStart: '2027-03-17', lateFinish: '2027-03-23' },
          { totalFloat: 0, freeFloat: 0 },
          { totalFloat: 0, freeFloat: 0 },
          { totalFloat: 0, freeFloat: 0 },
        ],
      },
    },
    {
      title: 'Textbook: nine-activity site work',
      inputs: {
        start: '2027-03-01',
        week: 'every',
        tasks: [
          task('Site clearing', 4),
          task('Tree removal', 3),
          task('General excavation', 8, 'Site clearing'),
          task('Grading', 7, 'Site clearing'),
          task('Trench excavation', 9, 'Tree removal, General excavation'),
          task('Formwork and rebar', 12, 'Tree removal, General excavation'),
          task('Sewer lines', 2, 'Grading, Trench excavation'),
          task('Other utilities', 5, 'Grading, Trench excavation'),
          task('Pour concrete', 6, 'Formwork and rebar, Sewer lines'),
        ],
      },
      outputs: {
        duration: 30,
        finish: '2027-03-30',
        criticalPath: 'Site clearing → General excavation → Formwork and rebar → Pour concrete',
        offsets: [
          { es: 0, lf: 4, ls: 0 },
          { es: 0, lf: 12, ls: 9 },
          { es: 4, lf: 12, ls: 4 },
          { es: 4, lf: 22, ls: 15 },
          { es: 12, lf: 22, ls: 13 },
          { es: 12, lf: 24, ls: 12 },
          { es: 21, lf: 24, ls: 22 },
          { es: 21, lf: 30, ls: 25 },
          { es: 24, lf: 30, ls: 24 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        start: '2027-03-01',
        tasks: [task('A', 1, 'C'), task('B', 1, 'A'), task('C', 1, 'B')],
      },
      message: 'loop',
    },
    { inputs: { start: '2027-03-01', tasks: [task('A', 1, 'Z')] }, message: 'not listed' },
  ],
});

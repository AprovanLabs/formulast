import {
  check,
  DAY,
  dateTimeSeconds,
  dayNumber,
  defineFormula,
  f,
  HOUR,
  MINUTE,
  timeSeconds,
  writeDateTime,
  writeDuration,
} from 'formulast';
import { ics, type Span, subtractSpans } from 'formulast/lib/clock';
import { daysOffInput, nameIndex, weekInput, worksOn } from '../_shared/w2-schedules-network';
import { chooseSet, type Job, placeWhole, sequence } from './plan';

const MOST = 30;
const PRIORITY = { high: 'High', medium: 'Medium', low: 'Low' };
const RANK = { high: 2, medium: 1, low: 0 };
const STATUS = { onTime: 'On time', late: 'Late', unscheduled: 'Unscheduled' };
type Status = keyof typeof STATUS;

const task = (
  name: string,
  minutes: number,
  priority: keyof typeof PRIORITY = 'medium',
  due: string | null = null,
) => ({
  task: name,
  length: minutes * MINUTE,
  priority,
  due: due?.slice(0, 10) ?? null,
  dueTime: due?.slice(11) ?? null,
});
const busy = (date: string, from: string, to: string) => ({ date, from, to });

/** When a task is due: its time on that date, or the end of that day's shift. */
function deadline(t: { due: string | null; dueTime: string | null }, open: string, close: string) {
  if (t.due === null) return Infinity;
  const a = timeSeconds(open);
  const b = timeSeconds(close);
  const at = t.dueTime !== null ? timeSeconds(t.dueTime) : b <= a ? b + DAY : b;
  return dayNumber(t.due) * DAY + at;
}

function busySpan(b: { date: string; from: string; to: string }): Span {
  const base = dayNumber(b.date) * DAY;
  const s = timeSeconds(b.from);
  const e = timeSeconds(b.to);
  return { start: base + s, end: base + (e < s ? e + DAY : e) };
}

export default defineFormula({
  title: 'Time block plan',
  summary:
    'Fits tasks with durations, deadlines, and priorities into your free working hours and flags what will be late.',
  about:
    'List your tasks and the hours you work. The plan finishes as many high-priority tasks on time as it can, then as many medium ones, then low ones. A deadline with no time means the end of that day’s working hours, and a task without a deadline counts as due at the end of the planning period. Among the tasks chosen, higher priority goes first whenever that keeps every deadline. Tasks that miss their deadline follow, most important first, unless you leave them out. By default a task can be split across breaks and days. Keeping tasks whole uses a quicker heuristic, so that plan is marked proven optimal only when everything fits on time. One task runs at a time.',
  tags: [
    'time blocking',
    'daily planner',
    'task scheduler',
    'to do list schedule',
    'when can i do my tasks',
    'can i finish before deadline',
    'prioritize tasks',
    'work week plan',
  ],
  sources: [
    {
      title:
        'Moore, An n Job, One Machine Sequencing Algorithm for Minimizing the Number of Late Jobs (1968)',
      url: 'https://doi.org/10.1287/mnsc.15.1.102',
    },
    {
      title:
        'Lawler and Moore, A Functional Equation and Its Application to Resource Allocation and Sequencing Problems (1969)',
      url: 'https://doi.org/10.1287/mnsc.16.1.77',
    },
  ],
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      help: 'Deadlines are optional. Without a time, a task is due when that workday ends.',
      min: 1,
      max: MOST,
      columns: {
        task: f.text({ label: 'Task', maxLength: 40 }),
        length: f.duration({ label: 'Duration', min: 5 * MINUTE, max: 100 * HOUR }),
        priority: f.choice({ label: 'Priority', options: PRIORITY, default: 'medium' }),
        due: f.optional(f.date({ label: 'Due date' })),
        dueTime: f.optional(f.time({ label: 'Due time' })),
      },
    }),
    start: f.datetime({ label: 'Plan from' }),
    days: f.integer({
      label: 'Days to plan',
      min: 1,
      max: 31,
      default: 7,
      help: 'Calendar days from the start date.',
    }),
    dayStart: f.time({ label: 'Workday starts', default: '09:00' }),
    dayEnd: f.time({
      label: 'Workday ends',
      default: '17:00',
      help: 'An end before the start runs past midnight.',
    }),
    busy: f.table({
      label: 'Busy times',
      help: 'Meetings and other time to keep clear. An end before the start runs past midnight.',
      max: 40,
      default: [],
      columns: {
        date: f.date({ label: 'Date' }),
        from: f.time({ label: 'From' }),
        to: f.time({ label: 'To' }),
      },
    }),
    breakAt: f.optional(f.time({ label: 'Daily break starts' })),
    breakLength: f.duration({
      label: 'Daily break length',
      min: 0,
      max: 4 * HOUR,
      default: HOUR,
      advanced: true,
    }),
    week: weekInput('monFri', true),
    daysOff: daysOffInput('Days off'),
    split: f.boolean({ label: 'Split tasks across gaps', default: true, advanced: true }),
    lateWork: f.choice({
      label: 'Tasks that miss their deadline',
      options: { after: 'Schedule late', skip: 'Leave unscheduled' },
      default: 'after',
      advanced: true,
    }),
  },
  outputs: {
    onTime: f.integer({ label: 'Tasks on time' }),
    late: f.integer({ label: 'Late tasks' }),
    unscheduled: f.integer({ label: 'Unscheduled tasks' }),
    doneBy: f.optional(f.datetime({ label: 'Last block ends' })),
    booked: f.duration({ label: 'Time booked' }),
    free: f.duration({ label: 'Time left free' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'Whether no other choice of tasks could finish more important work on time.',
    }),
    problems: f.table({
      label: 'Late or unscheduled',
      columns: {
        task: f.text({ label: 'Task' }),
        status: f.choice({ label: 'Status', options: STATUS }),
        lateBy: f.optional(f.duration({ label: 'Late by' })),
        reason: f.text({ label: 'Why' }),
      },
    }),
    blocks: f.table({
      label: 'Time blocks',
      max: 150,
      columns: {
        task: f.text({ label: 'Task' }),
        begins: f.datetime({ label: 'Start' }),
        ends: f.datetime({ label: 'End' }),
        length: f.duration({ label: 'Length' }),
        status: f.choice({ label: 'Status', options: STATUS }),
      },
    }),
    outcome: f.hidden(
      f.table({
        label: 'Outcome per task',
        columns: {
          task: f.text({ label: 'Task' }),
          priority: f.choice({ label: 'Priority', options: PRIORITY }),
          status: f.choice({ label: 'Status', options: STATUS }),
          begins: f.optional(f.datetime({ label: 'Start' })),
          ends: f.optional(f.datetime({ label: 'End' })),
          lateBy: f.duration({ label: 'Late by' }),
        },
      }),
    ),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  compute: (inp) => {
    const { tasks, split } = inp;
    const { names } = nameIndex(
      tasks.map((t) => t.task),
      'task',
      'tasks',
    );
    const from = dateTimeSeconds(inp.start);
    const open = timeSeconds(inp.dayStart);
    let close = timeSeconds(inp.dayEnd);
    if (close <= open) close += DAY;
    const works = worksOn(inp.week, inp.daysOff);
    const cut: Span[] = inp.busy.map((b) => {
      const s = busySpan(b);
      check(s.end > s.start, 'Each busy time needs different start and end times.', 'busy');
      return s;
    });
    const pause = inp.breakAt === null ? null : timeSeconds(inp.breakAt);
    const pauseLen = Math.round(inp.breakLength);
    const first = Math.floor(from / DAY);
    const shifts: Span[] = [];
    // An overnight shift that began the day before may still be running.
    for (let d = first - 1; d < first + inp.days; d++) {
      if (!works(d)) continue;
      const base = d * DAY;
      shifts.push({ start: Math.max(from, base + open), end: base + close });
      if (pause !== null && pauseLen > 0) {
        const p = base + (pause < open && close > DAY ? pause + DAY : pause);
        cut.push({ start: p, end: p + pauseLen });
      }
    }
    const wins = subtractSpans(shifts, cut);
    check(wins.length, 'There is no free working time in this period.', 'days');

    // Axis position at the start of each window.
    const offs: number[] = [];
    let cap = 0;
    for (const w of wins) {
      offs.push(cap);
      cap += w.end - w.start;
    }
    const toAxis = (t: number) => {
      let a = 0;
      for (const w of wins) {
        if (t <= w.start) break;
        a += Math.min(t, w.end) - w.start;
      }
      return a;
    };

    const len = tasks.map((t) => Math.round(t.length));
    const due = tasks.map((t, i) => {
      check(t.due !== null || t.dueTime === null, `Give "${names[i]}" a due date too.`, 'tasks');
      return deadline(t, inp.dayStart, inp.dayEnd);
    });
    const lateOk = inp.lateWork === 'after';
    const pieces: { i: number; start: number; end: number }[] = [];
    let optimal: boolean;

    if (split) {
      const jobs: Job[] = tasks.map((t, i) => ({
        len: len[i],
        due: due[i] === Infinity ? cap : toAxis(due[i]),
        rank: RANK[t.priority],
      }));
      const pick = chooseSet(jobs, cap);
      optimal = pick.optimal;
      const order = sequence(jobs, pick.chosen, cap);
      if (lateOk)
        order.push(
          ...jobs
            .map((_, i) => i)
            .filter((i) => !pick.chosen.has(i) && due[i] !== Infinity)
            .sort((a, b) => jobs[b].rank - jobs[a].rank || due[a] - due[b] || a - b),
        );
      let used = 0;
      let w = 0;
      for (const i of order) {
        if (used + len[i] > cap) continue;
        let left = len[i];
        while (left > 0) {
          while (used >= offs[w] + wins[w].end - wins[w].start) w++;
          const s = wins[w].start + used - offs[w];
          const take = Math.min(left, wins[w].end - s);
          pieces.push({ i, start: s, end: s + take });
          used += take;
          left -= take;
        }
      }
    } else {
      const jobs: Job[] = tasks.map((t, i) => ({
        len: len[i],
        due: due[i],
        rank: RANK[t.priority],
      }));
      const r = placeWhole(jobs, wins, lateOk);
      optimal = r.optimal;
      for (const [i, s] of r.placed) pieces.push({ i, start: s, end: s + len[i] });
      pieces.sort((a, b) => a.start - b.start);
    }
    check(
      pieces.length <= 150,
      'This plan has too many separate blocks. Plan fewer days or tasks.',
      'days',
    );

    const span = new Map<number, Span>();
    for (const p of pieces) {
      const s = span.get(p.i);
      if (s) s.end = p.end;
      else span.set(p.i, { start: p.start, end: p.end });
    }
    const show = (t: number) => writeDateTime(t, 'start');
    /** The longest unbroken stretch of free time before `limit`. */
    const widest = (limit: number) => {
      let m = 0;
      for (const w of wins) {
        if (w.start >= limit) break;
        m = Math.max(m, Math.min(w.end, limit) - w.start);
      }
      return m;
    };
    const widestEver = widest(Infinity);
    const crowded = 'Other tasks took the free time it needed.';
    const explain = (i: number, placed: boolean) => {
      const before = due[i] === Infinity ? cap : toAxis(due[i]);
      const tooLong = !split && len[i] > widestEver;
      let why: string;
      if (due[i] <= from) why = 'The deadline has already passed.';
      else if (len[i] > cap) return 'Longer than all the free time in this period.';
      else if (tooLong) return 'Longer than any unbroken stretch of free time.';
      else if (len[i] > before) why = 'Not enough free time before the deadline.';
      else if (!split && len[i] > widest(due[i]))
        why = `No unbroken ${writeDuration(len[i])} stretch of free time before the deadline.`;
      else return crowded;
      // Late work was allowed, so say what kept the task out of the plan altogether.
      if (placed || !lateOk) return why;
      if (len[i] > cap) return `${why} It is also longer than all the free time in this period.`;
      if (tooLong) return `${why} It is also longer than any unbroken stretch of free time.`;
      return `${why} Other tasks took the time for doing it late.`;
    };
    const problems: { task: string; status: Status; lateBy: number | null; reason: string }[] = [];
    const outcome = tasks.map((t, i) => {
      const s = span.get(i);
      const lateBy = s ? Math.max(0, s.end - due[i]) : 0;
      const status: Status = !s ? 'unscheduled' : lateBy > 0 ? 'late' : 'onTime';
      if (status !== 'onTime') {
        const reason = explain(i, !!s);
        problems.push({ task: names[i], status, lateBy: s ? lateBy : null, reason });
      }
      return {
        task: names[i],
        priority: t.priority,
        status,
        begins: s ? show(s.start) : null,
        ends: s ? show(s.end) : null,
        lateBy,
      };
    });
    const count = (k: Status) => outcome.filter((o) => o.status === k).length;
    const booked = pieces.reduce((t, p) => t + p.end - p.start, 0);
    const blocks = pieces.map((p) => ({
      task: names[p.i],
      begins: show(p.start),
      ends: show(p.end),
      length: p.end - p.start,
      status: outcome[p.i].status,
    }));
    return {
      onTime: count('onTime'),
      late: count('late'),
      unscheduled: count('unscheduled'),
      doneBy: blocks.length ? blocks[blocks.length - 1].ends : null,
      booked,
      free: cap - booked,
      optimal,
      problems,
      blocks,
      outcome,
      calendar: blocks.length
        ? ics(
            blocks.map((b) => ({ title: b.task, start: b.begins, end: b.ends })),
            { name: 'Time blocks' },
          )
        : '',
    };
  },
  checks: {
    'Blocks never overlap': (o) =>
      o.blocks.every(
        (b, i) => !i || dateTimeSeconds(b.begins) >= dateTimeSeconds(o.blocks[i - 1].ends),
      ),
    'Scheduled tasks get all their time': (o, inp) => {
      const got = new Map<string, number>();
      for (const b of o.blocks) got.set(b.task, (got.get(b.task) ?? 0) + b.length);
      return o.outcome.every(
        (r, i) =>
          (got.get(r.task) ?? 0) ===
          (r.status === 'unscheduled' ? 0 : Math.round(inp.tasks[i].length)),
      );
    },
    'On-time tasks meet their deadlines': (o, inp) =>
      o.outcome.every((r, i) => {
        const d = deadline(inp.tasks[i], inp.dayStart, inp.dayEnd);
        return r.status !== 'onTime' || dateTimeSeconds(r.ends!) <= d;
      }),
    'Blocks avoid busy times': (o, inp) =>
      o.blocks.every(
        (b) =>
          dateTimeSeconds(b.begins) >= dateTimeSeconds(inp.start) &&
          inp.busy.every((x) => {
            const s = busySpan(x);
            return dateTimeSeconds(b.ends) <= s.start || dateTimeSeconds(b.begins) >= s.end;
          }),
      ),
  },
  probes: [
    {
      start: '2027-03-01T00:00',
      days: 31,
      week: 'every',
      dayStart: '00:00',
      dayEnd: '00:00',
      breakAt: null,
      busy: [],
      tasks: Array.from({ length: MOST }, (_, i) => ({
        task: `T${i}`,
        length: 40000 + i * 1777 + ((i * 7919) % 5000),
        priority: (['high', 'medium', 'low'] as const)[i % 3],
        due: `2027-03-${12 + (i % 3)}`,
        dueTime: '12:00',
      })),
    },
    {
      start: '2027-03-01T09:00',
      days: 31,
      busy: [],
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(
          `T${i}`,
          97 + ((i * 53) % 400),
          (['high', 'medium', 'low'] as const)[i % 3],
          `2027-03-${String(8 + ((i * 7) % 20)).padStart(2, '0')}T15:00`,
        ),
      ),
    },
    {
      start: '2027-03-01T09:00',
      days: 31,
      busy: [],
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(
          `T${i}`,
          300 + i * 7,
          'medium',
          `2027-03-${String(10 + (i % 15)).padStart(2, '0')}T12:00`,
        ),
      ),
    },
    {
      start: '2027-03-01T09:00',
      days: 31,
      split: false,
      busy: [],
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(`T${i}`, 60 + i * 5, (['high', 'medium', 'low'] as const)[i % 3], '2027-03-12T12:00'),
      ),
    },
    {
      start: '2027-03-01T09:00',
      days: 31,
      week: 'every',
      dayStart: '08:00',
      dayEnd: '12:00',
      breakAt: '10:00',
      busy: [],
      tasks: Array.from({ length: MOST }, (_, i) => task(`T${i}`.padEnd(40, '\\'), 170)),
    },
  ],
  examples: [
    {
      title: 'Busy work week',
      inputs: {
        start: '2027-03-08T09:00',
        days: 3,
        breakAt: '12:30',
        busy: [busy('2027-03-08', '10:00', '11:00'), busy('2027-03-09', '14:00', '16:00')],
        tasks: [
          task('Client proposal', 240, 'high', '2027-03-09T12:00'),
          task('Fix billing bug', 150, 'high', '2027-03-08T17:00'),
          task('Quarterly report', 300, 'medium', '2027-03-10T17:00'),
          task('Interview prep', 90, 'medium', '2027-03-09T14:00'),
          task('Code review', 120, 'medium', '2027-03-09T17:00'),
          task('Team slides', 120, 'low', '2027-03-09T17:00'),
          task('Tidy shared drive', 180, 'low'),
          task('Expense report', 45, 'low', '2027-03-10T17:00'),
        ],
      },
      outputs: {
        onTime: 6,
        late: 1,
        unscheduled: 1,
        doneBy: '2027-03-10T16:45',
        booked: 1065 * MINUTE,
        free: 15 * MINUTE,
        optimal: true,
        problems: [
          { task: 'Team slides', status: 'late', lateBy: 1425 * MINUTE },
          { task: 'Tidy shared drive', status: 'unscheduled' },
        ],
      },
    },
    {
      title: 'One afternoon, tasks kept whole',
      inputs: {
        start: '2027-03-10T13:00',
        days: 1,
        split: false,
        busy: [busy('2027-03-10', '14:30', '15:00')],
        tasks: [
          task('Write summary', 90, 'high', '2027-03-10T14:30'),
          task('Review contract', 60, 'medium'),
          task('Answer email', 60, 'low'),
        ],
      },
      outputs: {
        onTime: 3,
        doneBy: '2027-03-10T17:00',
        free: 0,
        optimal: true,
        blocks: [
          { task: 'Write summary', begins: '2027-03-10T13:00', ends: '2027-03-10T14:30' },
          { task: 'Review contract', begins: '2027-03-10T15:00', ends: '2027-03-10T16:00' },
          { task: 'Answer email', begins: '2027-03-10T16:00', ends: '2027-03-10T17:00' },
        ],
      },
    },
    {
      title: 'Too much for one day',
      inputs: {
        start: '2027-03-12T09:00',
        days: 1,
        lateWork: 'skip',
        tasks: [
          task('Audit', 300, 'medium', '2027-03-12T17:00'),
          task('Invoices', 180, 'medium', '2027-03-12T17:00'),
          task('Payroll', 240, 'medium', '2027-03-12T17:00'),
          task('Board memo', 60, 'high', '2027-03-12T10:00'),
        ],
      },
      outputs: {
        onTime: 3,
        unscheduled: 1,
        booked: 480 * MINUTE,
        optimal: true,
        problems: [{ task: 'Audit', status: 'unscheduled' }],
      },
    },
  ],
  refusals: [
    {
      inputs: { start: '2027-03-13T09:00', days: 2, tasks: [task('A', 30)] },
      message: 'no free working time',
    },
    {
      inputs: { start: '2027-03-12T09:00', tasks: [task('A', 30), task('a', 30)] },
      message: 'Two entries',
    },
  ],
});

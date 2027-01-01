import {
  check,
  DAY,
  dateTimeSeconds,
  defineFormula,
  f,
  HOUR,
  MINUTE,
  timeSeconds,
  writeDateTime,
} from 'formulast';
import { ics } from 'formulast/lib/clock';
import { clip, daysOffInput, network, weekInput, worksOn } from '../_shared/w2-schedules-network';

const MOST = 40;
const LONGEST = 90 * DAY;
const working = { clock: 'working' };

const task = (name: string, minutes: number, after = '', buffer = 0) => ({
  task: name,
  length: minutes * MINUTE,
  after,
  buffer: buffer ? buffer * MINUTE : null,
});
const hours = (name: string, h: number, after = '', buffer = 0) =>
  task(name, h * 60, after, buffer * 60);

/**
 * Maps positions on an axis of working seconds, where 0 is the deadline and earlier is
 * negative, back to the clock.
 */
function axis(
  end: number,
  open: number,
  close: number,
  works: (d: number) => boolean,
  need: number,
) {
  // Windows from the latest backward: [clock start, clock end, axis start].
  const wins: [number, number, number][] = [];
  let at = 0;
  for (let d = Math.floor(end / DAY); at > -need || !wins.length; d--) {
    check(d > -719162, 'That lands outside the supported years.', 'deadline');
    if (!works(d)) continue;
    const a = d * DAY + open;
    const b = Math.min(end, d * DAY + close);
    if (b <= a) continue;
    at -= b - a;
    wins.push([a, b, at]);
  }
  const find = (w: number, starting: boolean) => {
    // Latest window whose axis start lies before w (or at w, for a start).
    let [lo, hi] = [0, wins.length - 1];
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (starting ? wins[m][2] <= w : wins[m][2] < w) hi = m;
      else lo = m + 1;
    }
    return wins[lo][0] + (w - wins[lo][2]);
  };
  return { begin: (w: number) => find(w, true), stop: (w: number) => find(w, false) };
}

export default defineFormula({
  title: 'Backward schedule',
  summary:
    'Works back from a deadline or serving time to the latest start of each task, with dependencies and buffers.',
  about:
    'Say when everything must be ready and how long each task takes. Tasks that do not depend on each other run in parallel, and each starts as late as it can. A buffer on a task holds time free after it, which also lets a dish or step finish ahead of the rest. The final buffer sits between the last task and the deadline, and the gap between tasks applies wherever one task follows another. Slack is how much earlier a task could start without moving the first start. Times follow the wall clock, so a daylight saving change inside the plan is not adjusted for. Any number of tasks can run at once.',
  tags: [
    'reverse schedule',
    'backward planning',
    'cooking timeline',
    'when should i start',
    'what time to start cooking',
    'latest start time',
    'deadline planner',
    'just in time schedule',
  ],
  equation:
    'Finish = earliest start of the tasks after it − gap − own buffer\nFinish of a last task = deadline − final buffer − own buffer\nStart = finish − duration',
  sources: [
    {
      title:
        'Hendrickson, Project Management for Construction, ch. 10.6: backward pass on activity-on-node networks',
      url: 'https://www.cmu.edu/cee/projects/PMbook/10_Fundamental_Scheduling_Procedures.html',
    },
  ],
  inputs: {
    deadline: f.datetime({ label: 'Ready by' }),
    tasks: f.table({
      label: 'Tasks',
      help: 'Under After, list the tasks that must finish first, separated by commas. Buffer holds time free after that task.',
      min: 1,
      max: MOST,
      columns: {
        task: f.text({ label: 'Task', maxLength: 40 }),
        length: f.duration({ label: 'Duration', min: MINUTE, max: LONGEST }),
        after: f.text({ label: 'After', maxLength: 300, default: '' }),
        buffer: f.optional(f.duration({ label: 'Buffer', min: 0, max: 30 * DAY })),
      },
    }),
    finalBuffer: f.duration({
      label: 'Buffer before deadline',
      min: 0,
      max: 30 * DAY,
      default: 0,
    }),
    available: f.optional(
      f.datetime({
        label: 'Earliest you can start',
        help: 'Shows how much time is spare or short.',
      }),
    ),
    gap: f.duration({
      label: 'Gap between linked tasks',
      min: 0,
      max: 7 * DAY,
      default: 0,
      advanced: true,
    }),
    clock: f.choice({
      label: 'Count time',
      options: { always: 'Around the clock', working: 'Working hours only' },
      default: 'always',
    }),
    dayStart: f.time({ label: 'Workday starts', default: '09:00', when: working }),
    dayEnd: f.time({ label: 'Workday ends', default: '17:00', when: working }),
    week: weekInput('monFri', false, working),
    daysOff: daysOffInput('Days off', working),
  },
  outputs: {
    startBy: f.datetime({ label: 'Start by' }),
    doneBy: f.datetime({ label: 'All tasks done by' }),
    span: f.duration({ label: 'Time from start to deadline' }),
    spare: f.optional(
      f.duration({
        label: 'Spare time',
        help: 'Clock time between your earliest start and the first task. Negative means you are short.',
      }),
    ),
    feasible: f.optional(f.boolean({ label: 'Enough time' })),
    effort: f.duration({ label: 'Total task time' }),
    peak: f.integer({ label: 'Most tasks at once' }),
    chain: f.text({ label: 'Longest chain', maxLength: 2000 }),
    plan: f.table({
      label: 'Plan',
      columns: {
        task: f.text({ label: 'Task' }),
        begins: f.datetime({ label: 'Start' }),
        ends: f.datetime({ label: 'Finish' }),
        length: f.duration({ label: 'Duration' }),
        slack: f.optional(f.duration({ label: 'Slack' })),
      },
    }),
    timeline: f.hidden(
      f.table({
        label: 'Timeline',
        columns: {
          task: f.text({ label: 'Task' }),
          bar: f.text({ label: 'Bar' }),
          from: f.datetime({ label: 'From' }),
          to: f.datetime({ label: 'To' }),
          kind: f.choice({
            label: 'Kind',
            options: { chain: 'No slack', slack: 'Has slack', buffer: 'Buffer' },
          }),
        },
      }),
    ),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 30000 }),
  },
  chart: {
    type: 'timeline',
    title: 'Timeline',
    table: 'timeline',
    label: 'bar',
    lane: 'task',
    start: 'from',
    end: 'to',
    group: 'kind',
    lines: [{ x: 'deadline', label: 'Ready by' }],
  },
  compute: (inp) => {
    const { tasks, deadline, available, clock } = inp;
    const net = network(
      tasks.map((t) => t.task),
      tasks.map((t) => t.after),
      'tasks',
    );
    const n = tasks.length;
    const len = tasks.map((t) => Math.round(t.length));
    const buf = tasks.map((t) => Math.round(t.buffer ?? 0));
    const gap = Math.round(inp.gap);
    const end = dateTimeSeconds(deadline);
    const last = -Math.round(inp.finalBuffer);

    const fin = new Array<number>(n).fill(0);
    const beg = new Array<number>(n).fill(0);
    const next = new Array<number>(n).fill(-1);
    for (let k = n - 1; k >= 0; k--) {
      const i = net.order[k];
      let limit = net.after[i].length ? Infinity : last;
      for (const s of net.after[i])
        if (beg[s] - gap < limit) {
          limit = beg[s] - gap;
          next[i] = s;
        }
      fin[i] = limit - buf[i];
      beg[i] = fin[i] - len[i];
    }
    let first = 0;
    for (let i = 1; i < n; i++) if (beg[i] < beg[first]) first = i;
    const origin = beg[first];
    const early = new Array<number>(n).fill(origin);
    for (const i of net.order) {
      for (const p of net.before[i])
        early[i] = Math.max(early[i], early[p] + len[p] + buf[p] + gap);
    }

    let begin = (w: number) => end + w;
    let stop = begin;
    if (clock === 'working') {
      const [open, close] = [timeSeconds(inp.dayStart), timeSeconds(inp.dayEnd)];
      check(
        close - open >= HOUR,
        'The workday must end at least an hour after it starts.',
        'dayEnd',
      );
      check(-origin <= 1000 * (close - open), 'Keep the plan within 1,000 working days.', 'tasks');
      ({ begin, stop } = axis(end, open, close, worksOn(inp.week, inp.daysOff), -origin));
    }
    const show = (t: number) => writeDateTime(t, 'deadline');

    const chain: number[] = [];
    for (let i = first; i >= 0; i = next[i]) chain.push(i);

    const order = tasks
      .map((_, i) => i)
      .sort((a, b) => beg[a] - beg[b] || fin[a] - fin[b] || a - b);
    const events = tasks
      .flatMap((_, i) => [
        [beg[i], 1],
        [fin[i], -1],
      ])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let [now, peak] = [0, 0];
    for (const [, e] of events) {
      now += e;
      peak = Math.max(peak, now);
    }

    const plan = order.map((i) => ({
      task: net.names[i],
      begins: show(begin(beg[i])),
      ends: show(stop(fin[i])),
      length: len[i],
      slack: beg[i] - early[i] || null,
    }));
    const timeline: {
      task: string;
      bar: string;
      from: string;
      to: string;
      kind: 'chain' | 'slack' | 'buffer';
    }[] = [];
    // Short bars stay blank so their labels are never cut off.
    const whole = end - begin(origin);
    const fits = (text: string, a: number, b: number) => (b - a > whole * 0.09 ? text : '');
    order.forEach((i, k) => {
      const r = plan[k];
      timeline.push({
        task: r.task,
        bar: fits(r.begins.slice(11), begin(beg[i]), stop(fin[i])),
        from: r.begins,
        to: r.ends,
        kind: r.slack ? 'slack' : 'chain',
      });
      if (buf[i])
        timeline.push({
          task: r.task,
          bar: fits('Buffer', stop(fin[i]), stop(fin[i] + buf[i])),
          from: r.ends,
          to: show(stop(fin[i] + buf[i])),
          kind: 'buffer',
        });
    });
    const spare = available === null ? null : begin(origin) - dateTimeSeconds(available);
    return {
      startBy: show(begin(origin)),
      doneBy: show(stop(Math.max(...fin))),
      span: end - begin(origin),
      spare,
      feasible: spare === null ? null : spare >= 0,
      effort: len.reduce((t, x) => t + x, 0),
      peak,
      chain: clip(chain.map((i) => net.names[i]).join(' → ')),
      plan,
      timeline,
      calendar: ics(
        plan.map((r) => ({ title: r.task, start: r.begins, end: r.ends })),
        { name: 'Backward schedule' },
      ),
    };
  },
  checks: {
    'Dependencies hold': (o, i) => {
      const net = network(
        i.tasks.map((t) => t.task),
        i.tasks.map((t) => t.after),
        'tasks',
      );
      const row = new Map(o.plan.map((r) => [r.task, r]));
      const end = dateTimeSeconds(i.deadline);
      return net.names.every((name, k) => {
        const r = row.get(name)!;
        const [a, b] = [dateTimeSeconds(r.begins), dateTimeSeconds(r.ends)];
        return (
          b - a >= r.length &&
          b <= end &&
          (r.slack ?? 0) >= 0 &&
          net.before[k].every((p) => dateTimeSeconds(row.get(net.names[p])!.ends) <= a)
        );
      });
    },
    'The first task has no slack': (o) =>
      o.plan[0].slack === null && o.plan[0].begins === o.startBy,
  },
  probes: [
    {
      clock: 'working',
      dayStart: '09:00',
      dayEnd: '10:00',
      finalBuffer: 0,
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(`T${i}`.padEnd(40, '\\'), 24 * 60, i ? `T${i - 1}`.padEnd(40, '\\') : ''),
      ),
    },
    {
      tasks: Array.from({ length: MOST }, (_, i) =>
        task(
          `T${i}`.padEnd(40, '\\'),
          60,
          i > 3 ? [1, 2, 3].map((j) => `T${i - j}`.padEnd(40, '\\')).join(',') : '',
          10,
        ),
      ),
    },
  ],
  examples: [
    {
      title: 'Roast dinner at 18:30',
      inputs: {
        deadline: '2027-11-25T18:30',
        finalBuffer: 10 * MINUTE,
        tasks: [
          task('Prep vegetables', 30),
          task('Season roast', 15),
          task('Roast beef', 120, 'Season roast'),
          task('Rest roast', 30, 'Roast beef'),
          task('Carve', 10, 'Rest roast'),
          task('Boil potatoes', 25, 'Prep vegetables'),
          task('Mash potatoes', 10, 'Boil potatoes', 5),
          task('Roast carrots', 40, 'Prep vegetables'),
          task('Make gravy', 20, 'Roast beef'),
          task('Set the table', 15, '', 20),
        ],
      },
      outputs: {
        startBy: '2027-11-25T15:25',
        doneBy: '2027-11-25T18:20',
        span: 11100,
        effort: 18900,
        peak: 4,
        chain: 'Season roast → Roast beef → Rest roast → Carve',
        plan: [
          {
            task: 'Season roast',
            begins: '2027-11-25T15:25',
            ends: '2027-11-25T15:40',
            slack: null,
          },
          { task: 'Roast beef', begins: '2027-11-25T15:40', ends: '2027-11-25T17:40', slack: null },
          {
            task: 'Prep vegetables',
            begins: '2027-11-25T17:10',
            ends: '2027-11-25T17:40',
            slack: 6300,
          },
          {
            task: 'Boil potatoes',
            begins: '2027-11-25T17:40',
            ends: '2027-11-25T18:05',
            slack: 6300,
          },
          { task: 'Rest roast', begins: '2027-11-25T17:40', ends: '2027-11-25T18:10', slack: null },
          {
            task: 'Roast carrots',
            begins: '2027-11-25T17:40',
            ends: '2027-11-25T18:20',
            slack: 6300,
          },
          {
            task: 'Set the table',
            begins: '2027-11-25T17:45',
            ends: '2027-11-25T18:00',
            slack: 8400,
          },
          { task: 'Make gravy', begins: '2027-11-25T18:00', ends: '2027-11-25T18:20', slack: 1200 },
          {
            task: 'Mash potatoes',
            begins: '2027-11-25T18:05',
            ends: '2027-11-25T18:15',
            slack: 6300,
          },
          { task: 'Carve', begins: '2027-11-25T18:10', ends: '2027-11-25T18:20', slack: null },
        ],
      },
    },
    {
      title: 'Proposal over working hours',
      inputs: {
        deadline: '2027-06-04T15:00',
        clock: 'working',
        daysOff: ['2027-05-31'],
        finalBuffer: 2 * HOUR,
        gap: HOUR,
        tasks: [
          hours('Draft proposal', 12),
          hours('Budget', 6),
          hours('Legal review', 8, 'Draft proposal, Budget'),
          hours('Design layout', 10, 'Draft proposal'),
          hours('Final edits', 4, 'Legal review, Design layout'),
          hours('Submit', 1, 'Final edits'),
        ],
      },
      outputs: {
        startBy: '2027-05-28T15:00',
        doneBy: '2027-06-04T13:00',
        plan: [
          {
            task: 'Draft proposal',
            begins: '2027-05-28T15:00',
            ends: '2027-06-02T11:00',
            slack: null,
          },
          { task: 'Budget', begins: '2027-06-01T15:00', ends: '2027-06-02T13:00', slack: 28800 },
          {
            task: 'Design layout',
            begins: '2027-06-02T12:00',
            ends: '2027-06-03T14:00',
            slack: null,
          },
          {
            task: 'Legal review',
            begins: '2027-06-02T14:00',
            ends: '2027-06-03T14:00',
            slack: 7200,
          },
          {
            task: 'Final edits',
            begins: '2027-06-03T15:00',
            ends: '2027-06-04T11:00',
            slack: null,
          },
          { task: 'Submit', begins: '2027-06-04T12:00', ends: '2027-06-04T13:00', slack: null },
        ],
      },
    },
    {
      title: 'Early flight, not enough time',
      inputs: {
        deadline: '2027-04-10T07:15',
        available: '2027-04-10T04:30',
        finalBuffer: 15 * MINUTE,
        tasks: [
          task('Get ready', 40),
          task('Drive to airport', 50, 'Get ready'),
          task('Check bags', 20, 'Drive to airport'),
          task('Security', 30, 'Check bags'),
          task('Walk to gate', 15, 'Security'),
        ],
      },
      outputs: { startBy: '2027-04-10T04:25', spare: -300, feasible: false, peak: 1 },
    },
  ],
  refusals: [
    {
      inputs: { deadline: '2027-04-10T07:15', tasks: [task('A', 10, 'B'), task('B', 10, 'A')] },
      message: 'loop',
    },
    {
      inputs: {
        deadline: '2027-04-10T07:15',
        tasks: [task('A', 10)],
        clock: 'working',
        dayStart: '17:00',
        dayEnd: '09:00',
      },
      message: 'workday',
    },
  ],
});

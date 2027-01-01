import { check, defineFormula, f, formatNumber, refuse, sum } from 'formulast';
import { amount, extra, money } from '../_shared/common';
import { at, curve, type Point } from './crash';

const days = (label: string, help?: string) =>
  f.number({ label, unit: 'days', min: 0, max: 10000, help });
const span = (label: string) => f.number({ label, unit: 'days' });
const tidy = (x: number) => Math.round(x * 1e6) / 1e6 + 0;

const row = (
  task: string,
  after: string,
  normal: number,
  cost: number,
  crash: number,
  crashCost: number,
) => ({ task, after, normal, cost, crash, crashCost });

const BUILD = [
  row('A', '', 5, 500, 4, 600),
  row('B', 'A', 10, 1200, 6, 2000),
  row('C', 'A', 13, 3600, 11, 4800),
  row('D', 'B', 13, 300, 11, 600),
  row('E', 'C', 5, 1000, 4, 1400),
  row('F', 'E', 10, 2400, 8, 5400),
  row('G', 'D, F', 5, 700, 5, 700),
];

export default defineFormula({
  title: 'Schedule crashing',
  summary: 'Finds the cheapest set of tasks to shorten so a project finishes by a target duration.',
  about:
    'For each task, give the tasks it waits for, its normal duration and cost, and the shortest duration and cost you can reach by adding people or overtime. Cost is assumed to rise evenly between the two. The result is the true minimum over the whole network, including cases where several parallel paths must be shortened together or an earlier cut is later undone. Add an indirect cost per day, such as site overhead, and leave the target blank to get the duration with the lowest total cost. Where several plans cost the same, one of them is shown. Dependencies are finish-to-start with no lags.',
  tags: [
    'crashing',
    'time-cost tradeoff',
    'schedule compression',
    'crash cost',
    'critical path',
    'project controls',
    'how to shorten a project',
  ],
  equation:
    'cost slope = (crash cost − normal cost) ÷ (normal time − crash time)\nminimize Σ slope × time cut, subject to crash ≤ duration ≤ normal and finish ≤ target\ntotal cost = direct cost + indirect cost per day × duration',
  sources: [
    {
      title:
        'D. R. Fulkerson, A Network Flow Computation for Project Cost Curves, Management Science 7(2), 1961',
      url: 'https://doi.org/10.1287/mnsc.7.2.167',
    },
  ],
  chart: {
    type: 'line',
    table: 'tradeoff',
    x: 'time',
    y: ['total'],
    title: 'Total cost by duration',
    scale: 'fit',
  },
  inputs: {
    tasks: f.table({
      label: 'Tasks',
      min: 1,
      max: 30,
      columns: {
        task: f.text({ label: 'Task', maxLength: 40 }),
        after: f.text({
          label: 'After',
          help: 'Names of the tasks that must finish first, separated by commas.',
          maxLength: 200,
          default: '',
        }),
        normal: days('Normal time'),
        cost: amount('Normal cost', { max: 1e10 }),
        crash: days('Crashed time'),
        crashCost: amount('Crashed cost', { max: 1e10 }),
      },
    }),
    target: f.optional(
      days(
        'Target duration',
        'Leave blank for the lowest total cost, or the shortest schedule when there is no indirect cost.',
      ),
    ),
    indirect: extra('Indirect cost per day', { max: 1e9 }),
  },
  outputs: {
    added: money('Extra cost to crash'),
    duration: span('Planned duration'),
    total: money('Total cost'),
    normalTime: span('Normal duration'),
    shortest: span('Shortest possible duration'),
    saved: f.optional(money('Indirect cost saved')),
    plan: f.table({
      label: 'Tasks to shorten',
      columns: {
        task: f.text({ label: 'Task' }),
        cut: span('Cut by'),
        time: span('New duration'),
        slope: money('Cost per day'),
        spend: money('Extra cost'),
      },
    }),
    tradeoff: f.table({
      label: 'Time–cost tradeoff',
      columns: {
        time: span('Duration'),
        direct: money('Direct cost'),
        total: money('Total cost'),
      },
    }),
  },
  compute: ({ tasks, target, indirect }) => {
    const index = new Map<string, number>();
    const names = tasks.map((t, i) => {
      const s = t.task.trim();
      check(s, `Give task ${i + 1} a name.`, 'tasks');
      check(!s.includes(','), `Task names can’t contain commas: “${s}”.`, 'tasks');
      check(!index.has(s.toLowerCase()), `Two tasks are named “${s}”.`, 'tasks');
      index.set(s.toLowerCase(), i);
      return s;
    });
    let links = 0;
    const net = tasks.map((t, i) => {
      check(t.crash <= t.normal, `${names[i]}: crashed time can’t exceed normal time.`, 'tasks');
      check(
        t.crash === t.normal || t.crashCost >= t.cost,
        `${names[i]}: crashed cost can’t be below normal cost.`,
        'tasks',
      );
      const after = new Set<number>();
      for (const part of t.after.split(',')) {
        const s = part.trim();
        if (!s) continue;
        const p = index.get(s.toLowerCase());
        if (p === undefined)
          refuse(`${names[i]} waits for “${s}”, which isn’t in the list.`, 'tasks');
        after.add(p);
      }
      links += after.size;
      const room = t.normal - t.crash;
      return {
        after: [...after],
        normal: t.normal,
        crash: t.crash,
        slope: room > 0 ? (t.crashCost - t.cost) / room : 0,
      };
    });
    check(links <= 90, 'Use at most 90 dependencies.', 'tasks');
    const order: number[] = [];
    const placed = new Set<number>();
    while (order.length < net.length) {
      const before = order.length;
      net.forEach((t, i) => {
        if (!placed.has(i) && t.after.every((p) => placed.has(p))) {
          placed.add(i);
          order.push(i);
        }
      });
      check(order.length > before, 'The dependencies form a loop. Remove one of them.', 'tasks');
    }
    const base = sum(tasks.map((t) => t.cost));
    const points = curve(net, order);
    const first = points[0];
    const last = points[points.length - 1];
    const totalOf = (p: Point) => base + p.extra + indirect * p.time;
    let pick: Point;
    if (target !== null) {
      check(
        target >= last.time - 1e-7,
        `The shortest possible duration is ${formatNumber(tidy(last.time))} days.`,
        'target',
      );
      pick = at(points, target);
    } else if (indirect > 0) {
      pick = points.reduce((a, b) => (totalOf(b) < totalOf(a) - 1e-7 ? b : a));
    } else pick = last;

    const plan = net
      .map((t, i) => {
        const cut = tidy(t.normal - pick.durations[i]);
        return {
          task: names[i],
          cut,
          time: tidy(pick.durations[i]),
          slope: t.slope,
          spend: cut * t.slope,
        };
      })
      .filter((r) => r.cut > 0);
    // Merge breakpoints that lie on one straight stretch.
    const kept: Point[] = [];
    for (const p of points) {
      const k = kept.length;
      if (k >= 2) {
        const a = kept[k - 2];
        const b = kept[k - 1];
        const s1 = (b.extra - a.extra) / (a.time - b.time);
        const s2 = (p.extra - b.extra) / (b.time - p.time);
        if (Math.abs(s1 - s2) <= 1e-6 * Math.max(1, s1)) kept.pop();
      }
      kept.push(p);
    }
    return {
      added: tidy(pick.extra),
      duration: tidy(pick.time),
      total: totalOf(pick),
      normalTime: tidy(first.time),
      shortest: tidy(last.time),
      saved: indirect > 0 ? indirect * (first.time - pick.time) : null,
      plan,
      tradeoff: kept.reverse().map((p) => ({
        time: tidy(p.time),
        direct: base + p.extra,
        total: totalOf(p),
      })),
    };
  },
  examples: [
    {
      title: 'Finish three days early',
      inputs: { tasks: BUILD, target: 35 },
      outputs: {
        added: 1100,
        total: 10800,
        normalTime: 38,
        shortest: 32,
        plan: [
          { task: 'A', cut: 1 },
          { task: 'C', cut: 1 },
          { task: 'E', cut: 1 },
        ],
      },
    },
    {
      title: 'Lowest total cost with overhead',
      inputs: { tasks: BUILD, indirect: 500 },
      outputs: { duration: 36, added: 500, total: 28200, saved: 1000 },
    },
    {
      title: 'Shortest possible schedule',
      inputs: { tasks: BUILD },
      outputs: { duration: 32, total: 14400 },
    },
    {
      title: 'Two parallel paths',
      inputs: {
        tasks: [
          row('A', '', 10, 20000, 8, 26000),
          row('B', 'A', 8, 15000, 6, 19000),
          row('C', 'A', 6, 12000, 5, 14500),
          row('D', 'B, C', 6, 9000, 5, 13000),
        ],
        target: 19,
      },
      outputs: { added: 14000, total: 70000, normalTime: 24, shortest: 19 },
    },
    {
      title: 'Target already met',
      inputs: { tasks: [row('Design', '', 4, 800, 2, 1400)], target: 6 },
      outputs: { added: 0, duration: 4, plan: [] },
    },
  ],
  refusals: [
    { inputs: { tasks: BUILD, target: 30 }, message: 'shortest possible' },
    {
      inputs: { tasks: [row('A', 'B', 2, 1, 1, 2), row('B', 'A', 2, 1, 1, 2)] },
      message: 'loop',
    },
    { inputs: { tasks: [row('A', 'Z', 2, 1, 1, 2)] }, message: 'isn’t in the list' },
  ],
});

import { addMonths, check, dayNumber, defineFormula, f } from 'formulast';
import { dateAt, ics, weekdayOf } from 'formulast/lib/clock';
import { nameIndex, tidy } from '../_shared/w2-schedules-network';
import { assign, type Slot } from './rota';

const SLOTS = 120;
const CADENCE = {
  daily: 'Every day',
  weekdays: 'Weekdays (Mon–Fri)',
  weekly: 'Every week',
  fortnightly: 'Every two weeks',
  monthly: 'Every month',
};

export default defineFormula({
  title: 'Duty rotation',
  summary:
    'Builds a fair on-call or chore rota for several duties, skipping time off and reporting uncovered slots.',
  about:
    'Shares out turns on one or more duties. Each person holds at most one duty per turn and sits out any turn that overlaps their time off. The rota covers as many slots as possible, then evens out each person’s total load in proportion to their share, then mixes duties and avoids back-to-back turns where it can. Load is the sum of duty weights. Proven optimal means no rota could cover more slots or spread the total load more evenly; with unequal weights that proof is rarely available. Leave a person’s duties blank to let them take any duty.',
  tags: [
    'on call schedule',
    'chore chart',
    'rota',
    'roster',
    'fair rotation',
    'whose turn is it',
    'who is on call',
    'split chores fairly',
    'duty roster',
  ],
  equation:
    'Target load = total load × share / sum of shares\nImbalance = Σ (load − target)² / share',
  sources: [
    {
      title:
        'Edmonds and Karp, Theoretical Improvements in Algorithmic Efficiency for Network Flow Problems (1972)',
      url: 'https://doi.org/10.1145/321694.321699',
    },
  ],
  inputs: {
    people: f.table({
      label: 'People',
      help: 'Share scales how much each person takes. Under Only duties, list the duties someone can do, or leave blank for all.',
      min: 1,
      max: 20,
      columns: {
        name: f.text({ label: 'Name', maxLength: 30 }),
        share: f.percent({ label: 'Share', min: 10, max: 400, default: 100 }),
        only: f.text({ label: 'Only duties', maxLength: 200, default: '' }),
      },
    }),
    duties: f.table({
      label: 'Duties',
      help: 'Weight makes a heavier duty count for more.',
      min: 1,
      max: 8,
      default: [{ duty: 'On call', needed: 1, weight: 1 }],
      columns: {
        duty: f.text({ label: 'Duty', maxLength: 30 }),
        needed: f.integer({ label: 'People needed', min: 1, max: 5, default: 1 }),
        weight: f.number({ label: 'Weight', min: 0.5, max: 10, default: 1 }),
      },
    }),
    start: f.date({ label: 'First day' }),
    cadence: f.choice({ label: 'Hand over', options: CADENCE, default: 'weekly' }),
    turns: f.integer({ label: 'Number of turns', min: 1, max: 92, default: 8 }),
    timeOff: f.table({
      label: 'Time off',
      max: 60,
      default: [],
      columns: {
        person: f.text({ label: 'Person', maxLength: 30 }),
        from: f.date({ label: 'From' }),
        to: f.optional(f.date({ label: 'To', help: 'Blank for a single day.' })),
      },
    }),
    basis: f.choice({
      label: 'Fair share',
      options: { equal: 'Same for everyone', available: 'Scaled by availability' },
      default: 'equal',
      advanced: true,
      help: 'Scaling by availability gives people with time off a smaller share.',
    }),
  },
  outputs: {
    coverage: f.percent({ label: 'Slots covered', decimals: 1 }),
    uncoveredCount: f.integer({ label: 'Uncovered slots' }),
    spread: f.number({
      label: 'Largest gap from fair share',
      decimals: 1,
      help: 'The furthest any person’s load is from their target.',
    }),
    backToBack: f.integer({ label: 'Back-to-back turns' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'No rota covers more slots or balances total load better.',
    }),
    uncovered: f.table({
      label: 'Uncovered slots',
      columns: {
        from: f.date({ label: 'From' }),
        to: f.date({ label: 'To' }),
        duty: f.text({ label: 'Duty' }),
        missing: f.integer({ label: 'People missing' }),
      },
    }),
    fairness: f.table({
      label: 'Fairness',
      columns: {
        person: f.text({ label: 'Person' }),
        turns: f.integer({ label: 'Turns' }),
        load: f.number({ label: 'Load', decimals: 1 }),
        target: f.number({ label: 'Target', decimals: 1 }),
        available: f.integer({ label: 'Turns available' }),
      },
    }),
    perDuty: f.grid({
      label: 'Turns per duty',
      labels: true,
      of: f.integer({ label: 'Turns' }),
    }),
    rota: f.table({
      label: 'Rota',
      columns: {
        from: f.date({ label: 'From' }),
        to: f.date({ label: 'To' }),
        duty: f.text({ label: 'Duty' }),
        person: f.optional(f.text({ label: 'Person' })),
      },
    }),
    days: f.hidden(
      f.table({
        label: 'Calendar entries',
        max: 1000,
        columns: {
          day: f.date({ label: 'Day' }),
          entry: f.text({ label: 'Entry' }),
          duty: f.text({ label: 'Duty' }),
        },
      }),
    ),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  chart: {
    type: 'calendar',
    title: 'Rota calendar',
    table: 'days',
    date: 'day',
    label: 'entry',
    group: 'duty',
  },
  compute: ({ people, duties, start, cadence, turns, timeOff, basis }) => {
    const folk = nameIndex(
      people.map((p) => p.name),
      'person',
      'people',
    );
    const jobs = nameIndex(
      duties.map((d) => d.duty),
      'duty',
      'duties',
    );
    const D = duties.length;
    const perTurn = duties.reduce((t, d) => t + d.needed, 0);
    check(
      perTurn * turns <= SLOTS,
      `That is ${perTurn * turns} slots. Keep turns × people needed to ${SLOTS} or fewer.`,
      'turns',
    );

    const first = dayNumber(start);
    const spans: [number, number][] = [];
    if (cadence === 'weekdays') {
      for (let d = first; spans.length < turns; d++) if (weekdayOf(d) < 5) spans.push([d, d]);
    } else if (cadence === 'monthly') {
      dateAt(first + 31 * turns, 'start');
      for (let t = 0; t < turns; t++)
        spans.push([dayNumber(addMonths(start, t)), dayNumber(addMonths(start, t + 1)) - 1]);
    } else {
      const n = cadence === 'daily' ? 1 : cadence === 'weekly' ? 7 : 14;
      for (let t = 0; t < turns; t++) spans.push([first + t * n, first + t * n + n - 1]);
    }
    const date = (d: number) => dateAt(d, 'start');
    date(spans[turns - 1][1] + 1);

    const can = people.map(() => new Array<boolean>(turns).fill(true));
    for (const off of timeOff) {
      const p = folk.find(off.person, 'Time off', 'timeOff');
      const a = dayNumber(off.from);
      const b = off.to === null ? a : dayNumber(off.to);
      check(b >= a, `Time off for ${folk.names[p]} ends before it starts.`, 'timeOff');
      spans.forEach(([s, e], t) => {
        if (a <= e && b >= s) can[p][t] = false;
      });
    }
    const able = people.map((p, i) => {
      const only = jobs.list(p.only, folk.names[i], 'people');
      return duties.map((_, d) => !only.length || only.includes(d));
    });
    const free = can.map((c) => c.filter(Boolean).length);
    const share = people.map((p, i) =>
      basis === 'available' ? ((p.share / 100) * Math.max(free[i], 1e-6)) / turns : p.share / 100,
    );

    const slots: Slot[] = [];
    for (let t = 0; t < turns; t++)
      duties.forEach((d, k) => {
        for (let m = 0; m < d.needed; m++) slots.push({ turn: t, duty: k });
      });
    const r = assign({ slots, turns, weight: duties.map((d) => d.weight), share, can, able });

    const rota = slots.map((s, i) => ({
      from: date(spans[s.turn][0]),
      to: date(spans[s.turn][1]),
      duty: jobs.names[s.duty],
      person: r.who[i] < 0 ? null : folk.names[r.who[i]],
    }));
    const uncovered: { from: string; to: string; duty: string; missing: number }[] = [];
    const held = new Set<number>();
    let backToBack = 0;
    slots.forEach((s, i) => {
      const p = r.who[i];
      const row = rota[i];
      if (p < 0) {
        const last = uncovered[uncovered.length - 1];
        if (last && last.from === row.from && last.duty === row.duty) last.missing++;
        else uncovered.push({ from: row.from, to: row.to, duty: row.duty, missing: 1 });
        return;
      }
      held.add(p * turns + s.turn);
      if (s.turn > 0 && held.has(p * turns + s.turn - 1)) backToBack++;
    });

    // Long rotas mark only the first day of each turn.
    const length = spans[turns - 1][1] - spans[0][0] + 1;
    const every = length * perTurn <= 400;
    const days: { day: string; entry: string; duty: string }[] = [];
    slots.forEach((s, i) => {
      const entry = rota[i].person ?? 'Uncovered';
      const { duty } = rota[i];
      const [a, b] = spans[s.turn];
      for (let d = a; d <= (every ? b : a); d++) days.push({ day: date(d), entry, duty });
    });

    const missing = r.who.filter((p) => p < 0).length;
    const counts = (p: number) => r.count.slice(p * D, p * D + D);
    const covered = rota.filter((x) => x.person !== null);
    return {
      coverage: (100 * (slots.length - missing)) / slots.length,
      uncoveredCount: missing,
      spread: Math.max(...r.load.map((x, p) => Math.abs(x - r.target[p]))),
      backToBack,
      optimal: r.optimal,
      uncovered,
      fairness: folk.names.map((person, p) => ({
        person,
        turns: counts(p).reduce((a, b) => a + b, 0),
        load: r.load[p],
        target: r.target[p],
        available: free[p],
      })),
      perDuty:
        D > 1
          ? { columns: jobs.names, labels: folk.names, rows: folk.names.map((_, p) => counts(p)) }
          : { columns: [], labels: [], rows: [] },
      rota,
      days,
      calendar: covered.length
        ? ics(
            covered.map((x) => ({
              title: `${x.duty}: ${x.person}`,
              start: x.from,
              end: date(dayNumber(x.to) + 1),
            })),
            { name: 'Duty rota' },
          )
        : '',
    };
  },
  checks: {
    'Nobody works during time off': (o, i) =>
      o.rota.every((r) =>
        i.timeOff.every(
          (off) =>
            r.person === null ||
            tidy(off.person).toLowerCase() !== r.person.toLowerCase() ||
            off.from > r.to ||
            (off.to ?? off.from) < r.from,
        ),
      ),
    'One duty per person per turn': (o) => {
      const seen = new Set<string>();
      return o.rota.every((r) => {
        if (r.person === null) return true;
        const k = `${r.from}|${r.person}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    },
    'Counts add up': (o) =>
      o.fairness.reduce((t, x) => t + x.turns, 0) + o.uncoveredCount === o.rota.length &&
      o.uncovered.reduce((t, x) => t + x.missing, 0) === o.uncoveredCount,
    'Targets add up to the load': (o) =>
      Math.abs(o.fairness.reduce((t, x) => t + x.load - x.target, 0)) < 1e-6,
  },
  probes: [false, true].map((weighted) => ({
    people: Array.from({ length: 20 }, (_, i) => ({
      name: `P${i}`.padEnd(30, '\\'),
      share: 50 + i * 10,
      only: i % 4 ? '' : 'D0'.padEnd(30, '\\'),
    })),
    duties: Array.from({ length: 4 }, (_, i) => ({
      duty: `D${i}`.padEnd(30, '\\'),
      needed: 1,
      weight: weighted ? 1 + i : 1,
    })),
    cadence: 'daily' as const,
    turns: 30,
    timeOff: Array.from({ length: 20 }, (_, i) => ({
      person: `P${i}`.padEnd(30, '\\'),
      from: '2027-03-01',
      to: `2027-03-${String(5 + i).padStart(2, '0')}`,
    })),
    start: '2027-03-01',
  })),
  examples: [
    {
      title: 'Weekly on-call with backup',
      inputs: {
        people: [{ name: 'Amara' }, { name: 'Ben' }, { name: 'Chen' }, { name: 'Dana' }],
        duties: [{ duty: 'Primary' }, { duty: 'Backup' }],
        start: '2027-03-01',
        cadence: 'weekly',
        turns: 4,
        timeOff: [
          { person: 'Ben', from: '2027-03-08', to: '2027-03-12' },
          { person: 'Dana', from: '2027-03-22', to: '2027-03-26' },
        ],
      },
      outputs: {
        coverage: 100,
        uncoveredCount: 0,
        spread: 0,
        optimal: true,
        fairness: [2, 2, 2, 2].map((turns) => ({ turns, target: 2 })),
      },
    },
    {
      title: 'Household chores',
      inputs: {
        people: [
          { name: 'Sam' },
          { name: 'Jo' },
          { name: 'Lee' },
          { name: 'Kit', only: 'Dishes, Bins' },
        ],
        duties: [
          { duty: 'Dishes', weight: 1 },
          { duty: 'Cooking', weight: 2 },
          { duty: 'Bins', weight: 0.5 },
        ],
        start: '2027-05-03',
        cadence: 'daily',
        turns: 7,
        timeOff: [
          { person: 'Jo', from: '2027-05-08', to: '2027-05-09' },
          { person: 'Lee', from: '2027-05-09' },
        ],
      },
      outputs: { uncoveredCount: 1, coverage: (100 * 20) / 21 },
    },
    {
      title: 'Only one valid rota',
      inputs: {
        people: [{ name: 'Ana' }, { name: 'Raj' }],
        start: '2027-06-04',
        cadence: 'weekdays',
        turns: 3,
        timeOff: [
          { person: 'Ana', from: '2027-06-04' },
          { person: 'Raj', from: '2027-06-07', to: '2027-06-08' },
          { person: 'Ana', from: '2027-06-08' },
        ],
      },
      outputs: {
        uncoveredCount: 1,
        optimal: true,
        rota: [
          { from: '2027-06-04', person: 'Raj' },
          { from: '2027-06-07', person: 'Ana' },
          { from: '2027-06-08', person: null },
        ],
        uncovered: [{ from: '2027-06-08', to: '2027-06-08', duty: 'On call', missing: 1 }],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        people: [{ name: 'Ana' }],
        start: '2027-06-04',
        timeOff: [{ person: 'Bob', from: '2027-06-04' }],
      },
      message: 'not listed',
    },
  ],
});

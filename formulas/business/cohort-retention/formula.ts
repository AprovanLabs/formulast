import { check, dayNumber, defineFormula, f, fromDayNumber, plural, round } from 'formulast';
import { clip, nameOf, type Period, periodOf, readEvents, startOf } from './events';
import samples from './samples.json';

const MONTHLY = samples.monthly.join('\n');
const WEEKLY = samples.weekly.join('\n');
const GAPS =
  'a,2027-01-04\na,2027-01-05\na,2027-01-07\nb,2027-01-04\nb,2027-01-05\nc,2027-01-04\nd,2027-01-05\nd,2027-01-06\nd,2027-01-06\ne,2027-01-05\nf,2027-01-07';
const MOST = 24;

const UNITS: Record<Period, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  quarter: 'Quarter',
  year: 'Year',
};
const byUnit = (make: (u: string) => string) => ({
  period: Object.fromEntries(
    Object.entries(UNITS).map(([k, u]) => [k, { label: make(u.toLowerCase()) }]),
  ),
});
const pct = (label: string, help?: string) => f.percent({ label, help, decimals: 1 });

export default defineFormula({
  title: 'Cohort retention',
  summary: 'Groups users by when they started and shows what share came back in each later period.',
  about:
    'Each user joins the cohort of the calendar period holding their first event, or their first start event. Classic retention counts a user in a later period when they had at least one event in it; rolling retention counts them when they were active in that period or any later one. Repeat events in one period count once. Weeks start on Monday, times are read as the date written, and a month-only date covers that whole month. Averages pool all cohorts old enough to have reached that age, so larger cohorts weigh more and the latest ages rest on few users. Column M3 means three months after the start. Users who were already active before your data begins look like new ones, so start the log early or give a start event.',
  tags: [
    'retention triangle',
    'cohort analysis',
    'retention curve',
    'user retention',
    'customer retention',
    'churn',
    'rolling retention',
    'how many users come back',
    'what is my retention rate',
  ],
  equation:
    'retention(c, k) = users of cohort c active in period c + k ÷ users in cohort c\naverage(k) = Σ active users at age k ÷ Σ users in cohorts observed at age k',
  sources: [
    {
      title: 'D. Croll and B. Yoskovitz, Lean Analytics (2013), on cohort analysis',
    },
    {
      title: 'Amplitude documentation: How the Retention Analysis chart calculates retention',
      url: 'https://amplitude.com/docs/analytics/charts/retention-analysis/retention-analysis-calculation',
    },
  ],
  inputs: {
    events: f.bulk({
      label: 'User events',
      help: 'One event per row: user, date (YYYY-MM-DD or YYYY-MM), and optionally an event name. With extra columns, add a header naming them.',
      syntax: 'csv',
    }),
    period: f.choice({
      label: 'Group by',
      default: 'month',
      options: { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year' },
    }),
    method: f.choice({
      label: 'Count a user as retained when',
      default: 'classic',
      options: {
        classic: 'Active in that period (classic)',
        rolling: 'Active in that period or later (rolling)',
      },
    }),
    later: f.integer({
      label: 'Later age to report',
      help: 'How many periods after the start.',
      min: 2,
      max: MOST,
      default: 3,
      follows: {
        period: {
          day: { default: 7, unit: 'days' },
          week: { default: 4, unit: 'weeks' },
          month: { unit: 'months' },
          quarter: { default: 2, unit: 'quarters' },
          year: { default: 2, unit: 'years' },
        },
      },
    }),
    startEvent: f.optional(
      f.text({
        label: 'Start event',
        help: 'Event name that puts a user in a cohort, such as signup. Blank uses each user’s first event.',
        maxLength: 100,
      }),
    ),
    returnEvent: f.optional(
      f.text({
        label: 'Return event',
        help: 'Event name that counts as activity, such as order. Blank counts every event.',
        maxLength: 100,
      }),
    ),
    show: f.choice({
      label: 'Show in the triangle',
      default: 'percent',
      options: { percent: 'Percent retained', users: 'Number of users' },
    }),
    includeStart: f.boolean({
      label: 'Include the starting period',
      help: 'Usually 100% for every cohort, which flattens the shading of later periods.',
      default: false,
      advanced: true,
    }),
    asOf: f.optional(
      f.date({
        label: 'Data runs through',
        help: 'Blank uses the latest event. Later events are ignored.',
        advanced: true,
      }),
    ),
    fullOnly: f.boolean({
      label: 'Leave out an unfinished last period',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    retention: f.percent({
      label: 'Retention after one month',
      decimals: 1,
      follows: byUnit((u) => `Retention after one ${u}`),
    }),
    laterRetention: f.optional(
      pct('Retention at the later age', 'Average over the cohorts observed for that long.'),
    ),
    users: f.integer({ label: 'Users' }),
    cohortCount: f.integer({ label: 'Cohorts' }),
    eventsUsed: f.integer({ label: 'Events read' }),
    columnsUsed: f.text({ label: 'Columns used' }),
    note: f.optional(f.text({ label: 'Note' })),
    triangle: f.grid({
      label: 'Retention triangle',
      labels: true,
      max: MOST,
      maxColumns: MOST + 1,
      of: f.optional(
        f.percent({
          label: 'Retained',
          decimals: 0,
          follows: { show: { users: { format: 'plain', label: 'Users retained' } } },
        }),
      ),
    }),
    curve: f.table({
      label: 'Average retention',
      max: MOST + 1,
      columns: {
        age: f.integer({
          label: 'Months since start',
          follows: byUnit((u) => `${u[0].toUpperCase()}${u.slice(1)}s since start`),
        }),
        retention: pct('Average retention'),
        retained: f.integer({ label: 'Users retained' }),
        eligible: f.integer({ label: 'Users observed' }),
        cohorts: f.integer({ label: 'Cohorts' }),
      },
    }),
    cohorts: f.table({
      label: 'Cohorts',
      max: MOST,
      columns: {
        cohort: f.text({ label: 'Cohort' }),
        start: f.date({ label: 'Starts' }),
        size: f.integer({ label: 'Users' }),
        first: f.optional(
          f.percent({
            label: 'After one month',
            decimals: 1,
            follows: byUnit((u) => `After one ${u}`),
          }),
        ),
        latest: f.optional(pct('Latest')),
      },
    }),
  },
  chart: [
    { type: 'heatmap', table: 'triangle', title: 'Retention by cohort' },
    {
      type: 'line',
      table: 'curve',
      title: 'Average retention curve',
      x: 'age',
      y: ['retention'],
      yRange: [0, 100],
    },
  ],
  compute: (i) => {
    const ev = readEvents(i.events);
    const p = i.period;
    const pick = (name: string | null, field: string) => {
      const want = (name ?? '').trim().toLowerCase();
      if (!want) return null;
      check(ev.kind, 'Add a third column with event names to filter by event.', field);
      if (!ev.kind.includes(want)) {
        const some = [...new Set(ev.kind)].slice(0, 6).map(clip).join(', ');
        check(false, `No event is named “${clip(want)}”. Events include: ${some}.`, field);
      }
      return want;
    };
    const startKind = pick(i.startEvent, 'startEvent');
    const backKind = pick(i.returnEvent, 'returnEvent');

    const n = ev.day.length;
    check(
      !ev.monthly || (p !== 'day' && p !== 'week'),
      `Some dates give only a month, so they can’t be grouped by ${p}. Group by month or longer.`,
      'period',
    );
    let end = -Infinity;
    if (i.asOf !== null) {
      check(
        i.asOf >= '1000' && i.asOf < '9001',
        'Choose a date between the years 1000 and 9000.',
        'asOf',
      );
      end = dayNumber(i.asOf);
    } else end = ev.through;

    let last = periodOf(end, p);
    const partial = startOf(last + 1, p) - 1 > end;
    if (partial && i.fullOnly) {
      end = startOf(last, p) - 1;
      last--;
    }

    const first = new Float64Array(ev.users).fill(Infinity);
    let used = 0;
    let ignored = 0;
    let started = 0;
    for (let k = 0; k < n; k++) {
      const d = ev.day[k];
      if (d > end) {
        ignored++;
        continue;
      }
      used++;
      if (startKind !== null && ev.kind![k] !== startKind) continue;
      const u = ev.user[k];
      if (d < first[u]) {
        if (first[u] === Infinity) started++;
        first[u] = d;
      }
    }
    check(
      used > 0,
      'No events fall on or before that date.',
      i.asOf !== null ? 'asOf' : 'fullOnly',
    );
    check(started > 0, 'No start events fall in the period covered.', 'startEvent');

    const memo = new Map<number, number>();
    const per = (d: number) => {
      let v = memo.get(d);
      if (v === undefined) {
        v = periodOf(d, p);
        memo.set(d, v);
      }
      return v;
    };
    const sizes = new Map<number, number>();
    const home = new Int32Array(ev.users);
    for (let u = 0; u < ev.users; u++) {
      if (first[u] === Infinity) continue;
      const c = per(first[u]);
      home[u] = c;
      sizes.set(c, (sizes.get(c) ?? 0) + 1);
    }
    let keys = [...sizes.keys()].sort((a, b) => a - b);
    check(
      last > keys[0],
      `All events fall in a single ${p}. Add later events or group by a shorter period.`,
      'period',
    );
    const notes: string[] = [];
    if (keys.length > MOST) {
      notes.push(`Showing the latest ${MOST} of ${keys.length} cohorts.`);
      keys = keys.slice(-MOST);
    }
    const span = last - keys[0];
    const depth = Math.min(span, MOST);
    if (span > MOST) notes.push(`Only the first ${MOST} ${p}s after the start are shown.`);
    const from = i.includeStart ? 0 : 1;

    const rowOf = new Map(keys.map((c, r) => [c, r]));
    const active = keys.map(() => new Array<number>(depth + 1).fill(0));
    const owner = new Int32Array(ev.users).fill(-1);
    for (let u = 0; u < ev.users; u++)
      if (first[u] !== Infinity) owner[u] = rowOf.get(home[u]) ?? -1;
    // One bit per user and age, or the latest age of each user.
    const rolling = i.method === 'rolling';
    const marks = new Int32Array(ev.users).fill(rolling ? -1 : 0);
    const strangers = new Uint8Array(ev.users);
    let left = 0;
    for (let k = 0; k < n; k++) {
      const d = ev.day[k];
      if (d > end) continue;
      const u = ev.user[k];
      const r = owner[u];
      if (r < 0) {
        if (first[u] === Infinity && !strangers[u]) {
          strangers[u] = 1;
          left++;
        }
        continue;
      }
      if (d < first[u] || (backKind !== null && ev.kind![k] !== backKind)) continue;
      const age = per(d) - home[u];
      if (rolling) {
        if (age > marks[u]) marks[u] = age;
      } else if (age <= depth && !(marks[u] & (1 << age))) {
        marks[u] |= 1 << age;
        active[r][age]++;
      }
    }
    if (rolling)
      for (let u = 0; u < ev.users; u++)
        for (let a = Math.min(marks[u], depth); a >= 0; a--) active[owner[u]][a]++;

    const curve = [];
    for (let a = 0; a <= depth; a++) {
      let retained = 0;
      let eligible = 0;
      let cohorts = 0;
      keys.forEach((c, r) => {
        if (c + a > last) return;
        retained += active[r][a];
        eligible += sizes.get(c)!;
        cohorts++;
      });
      curve.push({ age: a, retention: (retained / eligible) * 100, retained, eligible, cohorts });
    }

    const years = fromDayNumber(startOf(keys[0], p)).slice(0, 4) !== fromDayNumber(end).slice(0, 4);
    const names = keys.map((c) => nameOf(c, p, years));
    const ages: number[] = [];
    for (let a = from; a <= depth; a++) ages.push(a);
    const share = (r: number, a: number) => (active[r][a] / sizes.get(keys[r])!) * 100;
    const cohorts = keys.map((c, r) => {
      const reach = Math.min(last - c, depth);
      return {
        cohort: names[r],
        start: fromDayNumber(startOf(c, p)),
        size: sizes.get(c)!,
        first: reach >= 1 ? share(r, 1) : null,
        latest: reach >= 1 ? share(r, reach) : null,
      };
    });

    if (partial && !i.fullOnly)
      notes.push(
        `The last ${p} is unfinished (data through ${fromDayNumber(end)}), so its figures may be low.`,
      );
    if (ignored) notes.push(`${plural(ignored, 'event')} after ${fromDayNumber(end)} left out.`);
    if (left) notes.push(`${plural(left, 'user')} without a start event left out.`);
    if (i.later > depth) notes.push(`No cohort has been observed for ${i.later} ${p}s yet.`);

    return {
      retention: curve[1].retention,
      laterRetention: i.later <= depth ? curve[i.later].retention : null,
      users: cohorts.reduce((t, c) => t + c.size, 0),
      cohortCount: keys.length,
      eventsUsed: used,
      columnsUsed: ev.columns,
      note: notes.length ? notes.join(' ') : null,
      triangle: {
        columns: ages.map((a) => `${UNITS[p][0]}${a}`),
        labels: names.filter((_, r) => keys[r] + from <= last),
        rows: keys.flatMap((c, r) =>
          c + from > last
            ? []
            : [
                ages.map((a) =>
                  c + a > last ? null : i.show === 'users' ? active[r][a] : round(share(r, a), 2),
                ),
              ],
        ),
      },
      curve: curve.slice(from),
      cohorts,
    };
  },
  checks: {
    'No cohort retains more users than it has': (o) =>
      o.curve.every((c) => c.retained <= c.eligible && c.eligible <= o.users),
    'Rolling retention never rises': (o, i) =>
      i.method !== 'rolling' ||
      o.triangle.rows.every((row) =>
        row.every((v, k) => k === 0 || v === null || v <= row[k - 1]!),
      ),
  },
  examples: [
    {
      title: 'Six months of app activity',
      inputs: { events: MONTHLY },
      outputs: {
        retention: 59.43396226,
        laterRetention: 41.66666667,
        users: 131,
        cohortCount: 6,
      },
    },
    {
      title: 'Same users, rolling retention',
      inputs: { events: MONTHLY, method: 'rolling' },
      outputs: { retention: 63.20754717, laterRetention: 43.33333333 },
    },
    {
      title: 'Weekly orders after signup',
      inputs: {
        events: WEEKLY,
        period: 'week',
        startEvent: 'signup',
        returnEvent: 'order',
        includeStart: true,
      },
      outputs: { retention: 63.15789474, laterRetention: 38.88888889, users: 38 },
    },
    {
      title: 'User counts through May',
      inputs: { events: MONTHLY, show: 'users', asOf: '2027-05-31' },
      outputs: {
        retention: 58.33333333,
        users: 106,
        triangle: {
          rows: [
            [11, 9, 8, 7],
            [12, 10, 9, null],
            [11, 9, null, null],
            [15, null, null, null],
          ],
        },
      },
    },
    {
      title: 'Quarterly cohorts',
      inputs: { events: MONTHLY, period: 'quarter' },
      outputs: { retention: 51.66666667, laterRetention: null, cohortCount: 2 },
    },
    {
      title: 'Daily use with gaps, rolling',
      inputs: { events: GAPS, period: 'day', method: 'rolling', later: 3 },
      outputs: { retention: 60, laterRetention: 33.33333333, users: 6 },
    },
    {
      title: 'Yearly renewals',
      inputs: {
        events:
          'x,2027-03-01\nx,2028-03-01\nx,2029-03-01\ny,2027-05-01\ny,2028-05-01\nz,2027-06-01\nw,2028-02-01\nw,2029-02-01',
        period: 'year',
      },
      outputs: { retention: 75, laterRetention: 33.33333333 },
    },
  ],
  refusals: [
    { inputs: { events: 'a,2027-01-04\nb,2027-01-20' }, message: 'single month' },
    { inputs: { events: 'a,03/04/2027\nb,04/05/2027' }, message: 'YYYY-MM-DD' },
  ],
});

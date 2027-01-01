import {
  check,
  DAY,
  dateTimeSeconds,
  dayNumber,
  defineFormula,
  f,
  fromDayNumber,
  refuse,
  timeSeconds,
  WEEKDAYS,
  writeDateTime,
} from 'formulast';
import { clip, dow, inRange, OUTSIDE, weekdayIndex } from '../_shared/w1-cal';

const PRESETS: Record<string, number[]> = {
  monFri: [0, 1, 2, 3, 4],
  sunThu: [6, 0, 1, 2, 3],
  monSat: [0, 1, 2, 3, 4, 5],
  all: [0, 1, 2, 3, 4, 5, 6],
};
const SHOWN = 100;

function readDays(text: string): number[] {
  const one = (w: string) =>
    weekdayIndex.get(w.trim()) ??
    refuse(
      `"${clip(w.trim(), 20)}" is not a weekday. Write names like Mon, Wed-Fri.`,
      'customDays',
    );
  const out = new Set<number>();
  for (const part of text.toLowerCase().split(/[,;]+|\s+and\s+/)) {
    if (!part.trim()) continue;
    const ends = part.split(/\s*(?:-|–|\bto\b)\s*/);
    check(ends.length <= 2, 'Write each range as two weekdays, such as Mon-Thu.', 'customDays');
    const a = one(ends[0]);
    const b = ends.length === 2 ? one(ends[1]) : a;
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  check(out.size, 'Name at least one working weekday.', 'customDays');
  return [...out];
}

const shifting = { mode: ['add', 'subtract'] };

export default defineFormula({
  title: 'Working time deadline',
  summary:
    'Adds or subtracts working hours or days within opening hours, or measures the working time between two moments.',
  about:
    'Use this for support targets, turnaround times, and delivery promises. Only time inside opening hours on working weekdays counts, and holidays are skipped. Every working day has the same hours, with one optional break; a closing time of 00:00 means midnight, and shifts that cross midnight are not supported. When added time runs out exactly at closing, the result is that closing time. Working days keep the time of day: two working days after Thursday 10:00 is Monday 10:00. Before counting days, a start outside opening hours moves to the next opening (or back to the previous closing when subtracting). Working time is entered and reported in hours. Times are wall-clock times with no daylight saving adjustment. Results must fall in years 1 to 9999.',
  tags: [
    'dates',
    'business hours',
    'working hours',
    'sla deadline',
    'add business hours',
    'working time between dates',
    'opening hours',
    'turnaround time',
  ],
  inputs: {
    mode: f.choice({
      label: 'Calculate',
      options: {
        add: 'Add working time',
        subtract: 'Subtract working time',
        between: 'Working time between',
      },
      default: 'add',
    }),
    start: f.datetime({ label: 'Start' }),
    end: f.optional(f.datetime({ label: 'End', when: { mode: 'between' } })),
    unit: f.choice({
      label: 'Count in',
      options: { time: 'Working hours', days: 'Working days' },
      default: 'time',
      when: shifting,
    }),
    hours: f.optional(
      f.number({
        label: 'Working hours',
        help: 'Use decimals for part of an hour, such as 1.5 for 90 minutes.',
        unit: 'h',
        min: 0,
        max: 10000,
        when: { ...shifting, unit: 'time' },
      }),
    ),
    days: f.optional(
      f.integer({
        label: 'Working days',
        min: 0,
        max: 2000,
        when: { ...shifting, unit: 'days' },
        help: 'Lands at the same time of day that many working days away.',
      }),
    ),
    opens: f.time({ label: 'Opens', default: '09:00' }),
    closes: f.time({
      label: 'Closes',
      default: '17:00',
      help: '00:00 means midnight at the end of the day.',
    }),
    week: f.choice({
      label: 'Working weekdays',
      options: {
        monFri: 'Monday to Friday',
        sunThu: 'Sunday to Thursday',
        monSat: 'Monday to Saturday',
        all: 'Every day',
        custom: 'Custom',
      },
      default: 'monFri',
    }),
    customDays: f.text({
      label: 'Custom weekdays',
      default: 'Mon, Wed, Fri',
      maxLength: 100,
      when: { week: 'custom' },
      help: 'Names or ranges, such as Tue-Sat or Mon, Thu.',
    }),
    holidays: f.list({
      label: 'Holidays',
      of: f.date({ label: 'Holiday' }),
      max: 200,
      default: [],
    }),
    breakStart: f.optional(f.time({ label: 'Break starts', advanced: true })),
    breakEnd: f.optional(f.time({ label: 'Break ends', advanced: true })),
  },
  headline: { mode: { between: 'worked' } },
  outputs: {
    deadline: f.optional(
      f.datetime({ label: 'Deadline', follows: { mode: { subtract: { label: 'Latest start' } } } }),
    ),
    worked: f.number({ label: 'Working time', unit: 'h' }),
    weekday: f.optional(f.text({ label: 'Weekday' })),
    inDays: f.number({ label: 'In working days', unit: 'days', decimals: 2 }),
    elapsed: f.duration({ label: 'Elapsed clock time' }),
    daysUsed: f.integer({ label: 'Working days touched' }),
    skipped: f.integer({ label: 'Holidays skipped' }),
    note: f.optional(f.text({ label: 'Note' })),
    schedule: f.table({
      label: 'Day by day',
      max: SHOWN,
      columns: {
        date: f.date({ label: 'Date' }),
        weekday: f.text({ label: 'Weekday' }),
        from: f.time({ label: 'From' }),
        to: f.text({ label: 'To' }),
        time: f.number({ label: 'Working time', unit: 'h' }),
      },
    }),
  },
  compute: (i) => {
    const open = timeSeconds(i.opens);
    const close = timeSeconds(i.closes) || DAY;
    check(
      close > open,
      'Closing must be after opening on the same day. Use 00:00 for midnight.',
      'closes',
    );
    let blocks: [number, number][] = [[open, close]];
    check(
      (i.breakStart === null) === (i.breakEnd === null),
      'Give both the start and the end of the break.',
      i.breakStart === null ? 'breakStart' : 'breakEnd',
    );
    if (i.breakStart !== null && i.breakEnd !== null) {
      const [a, b] = [timeSeconds(i.breakStart), timeSeconds(i.breakEnd)];
      check(
        a > open && b > a && b < close,
        'The break must lie inside opening hours.',
        'breakStart',
      );
      blocks = [
        [open, a],
        [b, close],
      ];
    }
    const perDay = blocks.reduce((s, [a, b]) => s + b - a, 0);
    const week = [false, false, false, false, false, false, false];
    for (const d of i.week === 'custom' ? readDays(i.customDays) : PRESETS[i.week]) week[d] = true;
    const perWeek = week.filter(Boolean).length;
    const off = [...new Set(i.holidays.map(dayNumber))].filter((d) => week[dow(d)]);
    const offSet = new Set(off);
    const isWork = (d: number) => week[dow(d)] && !offSet.has(d);
    const guard = (d: number) => (inRange(d) ? d : refuse(OUTSIDE, 'start'));

    /** Working days in [a, b). */
    const countDays = (a: number, b: number) => {
      if (b <= a) return 0;
      let n = Math.floor((b - a) / 7) * perWeek;
      for (let d = a + Math.floor((b - a) / 7) * 7; d < b; d++) if (week[dow(d)]) n++;
      for (const h of off) if (h >= a && h < b) n--;
      return n;
    };
    /** Working seconds of day d inside [lo, hi) seconds of that day. */
    const within = (d: number, lo: number, hi: number) => {
      if (!isWork(d)) return 0;
      let s = 0;
      for (const [a, b] of blocks) s += Math.max(0, Math.min(b, hi) - Math.max(a, lo));
      return s;
    };
    const split = (t: number): [number, number] => {
      const d = Math.floor(t / DAY);
      return [d, t - d * DAY];
    };
    const measure = (a: number, b: number) => {
      const [d1, s1] = split(a);
      const [d2, s2] = split(b);
      if (d1 === d2) {
        const w = within(d1, s1, s2);
        return { w, n: w > 0 ? 1 : 0 };
      }
      const x = within(d1, s1, DAY);
      const y = within(d2, 0, s2);
      const mid = countDays(d1 + 1, d2);
      return { w: x + y + mid * perDay, n: mid + (x > 0 ? 1 : 0) + (y > 0 ? 1 : 0) };
    };

    const t0 = dateTimeSeconds(i.start);
    let t1 = t0;
    const notes: string[] = [];
    if (i.mode === 'between') {
      check(i.end, 'Enter the end.', 'end');
      t1 = dateTimeSeconds(i.end);
      check(t1 >= t0, 'The end must be on or after the start.', 'end');
    } else {
      const dir = i.mode === 'add' ? 1 : -1;
      const order = dir > 0 ? blocks : blocks.slice().reverse();
      let [d, s] = split(t0);
      if (i.unit === 'time') {
        check(i.hours !== null, 'Enter the working hours.', 'hours');
        const secs = i.hours * 3600;
        let left = Math.round(secs);
        if (Math.abs(left - secs) > 1e-6) notes.push('Rounded to whole seconds.');
        while (left > 0) {
          guard(d);
          if (isWork(d)) {
            for (const [a, b] of order) {
              const from = dir > 0 ? Math.max(a, s) : Math.min(b, s);
              const room = dir > 0 ? b - from : from - a;
              if (room <= 0) continue;
              if (left <= room) {
                s = from + dir * left;
                left = 0;
                break;
              }
              left -= room;
            }
            if (left === 0) break;
          }
          // Skip whole weeks while plenty remains.
          const weeks = Math.floor(left / (perDay * perWeek)) - 1;
          if (weeks > 0) {
            const nd = guard(d + dir * weeks * 7);
            const full = dir > 0 ? countDays(d + 1, nd + 1) : countDays(nd, d);
            left -= full * perDay;
            d = nd;
            s = dir > 0 ? DAY : 0;
          }
          d += dir;
          s = dir > 0 ? 0 : DAY;
        }
        t1 = d * DAY + s;
      } else check(i.days !== null, 'Enter the number of working days.', 'days');
      if (i.unit === 'days' && i.days) {
        // Move onto working time first.
        const inside =
          isWork(d) && blocks.some(([a, b]) => (dir > 0 ? s >= a && s < b : s > a && s <= b));
        if (!inside) {
          for (;;) {
            guard(d);
            const hit = isWork(d) ? order.find(([a, b]) => (dir > 0 ? a >= s : b <= s)) : undefined;
            if (hit) {
              s = dir > 0 ? hit[0] : hit[1];
              break;
            }
            d += dir;
            s = dir > 0 ? 0 : DAY;
          }
          notes.push(
            `Counting began at ${writeDateTime(d * DAY + s).replace('T', ' ')}, the nearest working time.`,
          );
        }
        for (let left = i.days; left > 0; ) {
          d = guard(d + dir);
          if (isWork(d)) left--;
        }
        t1 = d * DAY + s;
      }
    }
    const [a, b] = t1 < t0 ? [t1, t0] : [t0, t1];
    const { w, n } = measure(a, b);
    const [d1, s1] = split(a);
    const [d2, s2] = split(b);
    const clock = (s: number) => writeDateTime(s).slice(11);
    const schedule = [];
    for (let d = d1; d <= d2 && schedule.length < SHOWN && w > 0; d++) {
      const lo = d === d1 ? s1 : 0;
      const hi = d === d2 ? s2 : DAY;
      const time = within(d, lo, hi);
      if (!time) continue;
      const used = blocks.filter(([x, y]) => Math.min(y, hi) > Math.max(x, lo));
      const from = Math.max(used[0][0], lo);
      const to = Math.min(used[used.length - 1][1], hi);
      schedule.push({
        date: fromDayNumber(d),
        weekday: WEEKDAYS[dow(d)],
        from: clock(from),
        to: to === DAY ? '24:00' : clock(to),
        time: time / 3600,
      });
    }
    if (n > SHOWN) notes.push(`The table shows the first ${SHOWN} of ${n} days.`);
    const lastDay = s2 === 0 && b > a ? d2 - 1 : d2;
    return {
      deadline: i.mode === 'between' ? null : writeDateTime(t1, 'start'),
      worked: w / 3600,
      weekday: i.mode === 'between' ? null : WEEKDAYS[dow(Math.floor(t1 / DAY))],
      inDays: w / perDay,
      elapsed: b - a,
      daysUsed: n,
      skipped: off.filter((h) => h >= d1 && h <= lastDay).length,
      note: notes.length ? notes.join(' ') : null,
      schedule,
    };
  },
  checks: {
    'Working time fits in elapsed time': (o) => o.worked >= 0 && o.worked <= o.elapsed / 3600,
    'The full amount is used': (o, i) =>
      i.mode === 'between' ||
      i.unit !== 'time' ||
      o.worked === Math.round((i.hours ?? 0) * 3600) / 3600,
  },
  probes: [
    { hours: 10000, opens: '09:00', closes: '09:01', week: 'custom', customDays: 'Mon' },
    {
      mode: 'subtract',
      hours: 10000,
      opens: '09:00',
      closes: '09:01',
      week: 'custom',
      customDays: 'Mon',
    },
    { unit: 'days', days: 2000, week: 'custom', customDays: 'Sun' },
    { mode: 'between', start: '0001-01-01T00:00', end: '9999-12-31T23:59' },
    { start: '9999-12-31T12:00' },
  ],
  examples: [
    {
      title: 'Support ticket due in 12 working hours',
      inputs: { start: '2027-01-15T14:30', hours: 12, holidays: ['2027-01-18'] },
      outputs: { deadline: '2027-01-20T10:30', weekday: 'Wednesday', skipped: 1, daysUsed: 3 },
    },
    {
      title: 'Latest start before a launch',
      inputs: { mode: 'subtract', start: '2027-03-08T11:00', hours: 6 },
      outputs: { deadline: '2027-03-05T13:00' },
    },
    {
      title: 'Three working days to reply',
      inputs: { unit: 'days', days: 3, start: '2027-03-04T15:00' },
      outputs: { deadline: '2027-03-09T15:00', worked: 24 },
    },
    {
      title: 'Working time spent on a case',
      inputs: {
        mode: 'between',
        start: '2027-03-05T10:00',
        end: '2027-03-09T12:00',
        breakStart: '12:00',
        breakEnd: '13:00',
      },
      outputs: { worked: 16, daysUsed: 3 },
    },
    {
      title: 'Clinic open three days a week',
      inputs: {
        mode: 'subtract',
        unit: 'days',
        days: 2,
        start: '2027-03-13T10:00',
        opens: '08:00',
        closes: '14:00',
        week: 'custom',
        customDays: 'Mon, Wed, Fri',
      },
      outputs: { deadline: '2027-03-08T14:00' },
    },
  ],
  refusals: [
    {
      inputs: { start: '2027-01-15T10:00', opens: '22:00', closes: '06:00' },
      message: 'Closing must be after',
    },
    { inputs: { mode: 'between', start: '2027-01-15T10:00' }, message: 'Enter the end' },
  ],
});

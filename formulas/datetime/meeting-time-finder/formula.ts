import {
  check,
  DAY,
  dateTimeSeconds,
  dayNumber,
  defineFormula,
  f,
  HOUR,
  MINUTE,
  refuse,
  timeSeconds,
  WEEKDAYS,
  writeDateTime,
  writeDuration,
  writeTime,
} from 'formulast';
import { intersectSpans, mergeSpans, type Span, weekdayOf } from 'formulast/lib/clock';
import { TZ_SOURCE, TZ_YEARS, zoneName } from 'formulast/lib/zones';
import {
  changeText,
  cityOf,
  clockOf,
  dayLabel,
  dayOf,
  tidy,
  zoneTag,
} from '../_shared/w2-calendars-zones';
import { groupFit, nearest, personFit } from './fit';

const MOST = 20;
const WEEKS: Record<string, number[]> = {
  monFri: [0, 1, 2, 3, 4],
  sunThu: [6, 0, 1, 2, 3],
  monSat: [0, 1, 2, 3, 4, 5],
  every: [0, 1, 2, 3, 4, 5, 6],
};
const LONG = WEEKDAYS.map((w) => w.toLowerCase());

/** Reads "Mon-Thu, Sat" into weekday numbers. */
function readDays(text: string, field: string): Set<number> {
  const one = (w: string) => {
    const i = w.length >= 3 ? LONG.findIndex((d) => d.startsWith(w)) : -1;
    if (i >= 0) return i;
    if (w === 'tues') return 1;
    if (w === 'thurs') return 3;
    if (w === 'weds') return 2;
    return refuse(
      `"${w.slice(0, 20)}" is not a weekday. Write days like Sun-Thu or Mon, Wed.`,
      field,
    );
  };
  const t = text.trim().toLowerCase();
  if (['daily', 'every day', 'all'].includes(t)) return new Set(WEEKS.every);
  if (t === 'weekdays') return new Set(WEEKS.monFri);
  const days = new Set<number>();
  for (const part of t.replace(/\s*(-|–|—|\bto\b)\s*/g, '-').split(/[\s,;/&]+|\band\b/)) {
    if (!part) continue;
    const ends = part.split('-');
    check(ends.length <= 2, 'Write a range of days like Mon-Thu.', field);
    const [a, b] = [one(ends[0]), one(ends[ends.length - 1])];
    for (let d = a; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === b) break;
    }
  }
  check(days.size, 'Name at least one weekday, such as Mon-Thu.', field);
  return days;
}

const short = (d: number) => WEEKDAYS[weekdayOf(d)].slice(0, 3);
const round1 = (x: number) => Math.round(x * 10) / 10;

interface Candidate {
  s: number;
  score: number;
  inside: number;
  out: number;
  off: number;
}

export default defineFormula({
  title: 'Meeting time finder',
  summary:
    'Ranks meeting times by how well they fit the working hours and days of people in different time zones.',
  about:
    'Give each participant a time zone and, where theirs differ, their own hours and working days. Each candidate start is scored by how far the meeting reaches outside each person’s nearest working span. A person’s fit falls from 100% inside their hours to 0% at the stretch limit, and the group score sits halfway between the average and the worst fit, so one person rarely takes the whole burden. Ties go to more people inside their hours, less time outside, a spot nearer the middle of everyone’s day, then the earlier time. Hours ending before they start run overnight and belong to the day they begin. Daylight saving is applied for the dates searched (2025 to 2035). Every candidate is scored, so the top result is the best under this scoring.',
  tags: [
    'meeting planner',
    'best time to meet',
    'across time zones',
    'when can we all meet',
    'overlapping working hours',
    'world clock meeting',
    'remote team',
    'schedule',
    'time zone',
  ],
  equation:
    'outside = time before the working span starts + time after it ends\nfit = 100% × max(0, 1 − outside ÷ stretch limit)\nscore = (average fit + lowest fit) ÷ 2',
  sources: [TZ_SOURCE],
  inputs: {
    people: f.table({
      label: 'Participants',
      help: 'Empty hours or days use the defaults below. Days look like Sun-Thu or Mon, Wed, Fri. An end before the start runs overnight.',
      min: 2,
      max: MOST,
      columns: {
        name: f.optional(f.text({ label: 'Name', maxLength: 30 })),
        zone: f.zone({ label: 'Time zone' }),
        start: f.optional(f.time({ label: 'Starts' })),
        end: f.optional(f.time({ label: 'Ends' })),
        days: f.optional(f.text({ label: 'Days', maxLength: 60 })),
      },
    }),
    date: f.date({ label: 'Date' }),
    duration: f.duration({
      label: 'Meeting length',
      min: 5 * MINUTE,
      max: 12 * HOUR,
      default: HOUR,
    }),
    searchDays: f.integer({ label: 'Days to search', min: 1, max: 7, default: 1 }),
    zone: f.optional(
      f.zone({
        label: 'Show results in',
        help: 'Also sets where the searched dates begin. Empty uses the first participant’s zone.',
      }),
    ),
    dayStart: f.time({ label: 'Default start of day', default: '09:00' }),
    dayEnd: f.time({ label: 'Default end of day', default: '17:00' }),
    days: f.choice({
      label: 'Default working days',
      default: 'monFri',
      options: {
        monFri: 'Monday to Friday',
        sunThu: 'Sunday to Thursday',
        monSat: 'Monday to Saturday',
        every: 'Every day',
        custom: 'Other days',
      },
    }),
    customDays: f.text({
      label: 'Which days',
      maxLength: 60,
      default: 'Mon-Thu',
      when: { days: 'custom' },
    }),
    flex: f.duration({
      label: 'Stretch limit',
      help: 'How far outside working hours a meeting can reach before that person’s fit is zero.',
      min: 0,
      max: 12 * HOUR,
      default: 3 * HOUR,
      unit: 'h',
      advanced: true,
    }),
    step: f.choice({
      label: 'Try a start every',
      options: { m15: '15 minutes', m30: '30 minutes', m60: 'Hour' },
      default: 'm30',
      advanced: true,
    }),
    edges: f.boolean({
      label: 'Also try the edges of each workday',
      help: 'Adds starts that line up exactly with someone’s hours, useful for zones offset by 30 or 45 minutes.',
      default: true,
      advanced: true,
    }),
    distinct: f.boolean({ label: 'Skip overlapping suggestions', default: true, advanced: true }),
    limit: f.integer({ label: 'Suggestions', min: 1, max: 20, default: 5, advanced: true }),
  },
  outputs: {
    best: f.datetime({ label: 'Best start' }),
    verdict: f.text({ label: 'How it fits' }),
    score: f.percent({ label: 'Fit score', decimals: 0 }),
    inside: f.integer({ label: 'People within working hours' }),
    shownIn: f.zone({ label: 'Times shown in' }),
    optimal: f.boolean({
      label: 'Proven optimal',
      help: 'Every candidate start was scored.',
    }),
    ranked: f.table({
      label: 'Ranked times',
      columns: {
        rank: f.integer({ label: 'Rank' }),
        start: f.datetime({ label: 'Start' }),
        end: f.datetime({ label: 'End' }),
        score: f.percent({ label: 'Fit', decimals: 0 }),
        inside: f.integer({ label: 'In hours' }),
        outside: f.duration({ label: 'Total outside hours' }),
      },
    }),
    local: f.grid({ label: 'Local start for each person', labels: true }),
    everyone: f.table({
      label: 'Best time for each person',
      columns: {
        name: f.text({ label: 'Name' }),
        start: f.datetime({ label: 'Local start' }),
        end: f.time({ label: 'Local end' }),
        zone: f.text({ label: 'Zone' }),
        status: f.text({ label: 'Fit' }),
      },
    }),
    share: f.code({ label: 'Invitation text' }),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }) }),
    overlap: f.hidden(
      f.table({
        label: 'Time when everyone is working',
        columns: { start: f.datetime({ label: 'Start' }), end: f.datetime({ label: 'End' }) },
      }),
    ),
    detail: f.hidden(
      f.table({
        label: 'Fit of every suggestion',
        max: 400,
        columns: {
          rank: f.integer({ label: 'Rank' }),
          utc: f.text({ label: 'Start in UTC' }),
          name: f.text({ label: 'Name' }),
          start: f.datetime({ label: 'Local start' }),
          end: f.datetime({ label: 'Local end' }),
          outside: f.duration({ label: 'Outside hours' }),
          fit: f.percent({ label: 'Fit' }),
        },
      }),
    ),
    timeline: f.hidden(
      f.table({
        label: 'Working hours',
        columns: {
          name: f.text({ label: 'Name' }),
          what: f.text({ label: 'Local hours' }),
          start: f.datetime({ label: 'Start' }),
          end: f.datetime({ label: 'End' }),
          kind: f.text({ label: 'Kind' }),
        },
      }),
    ),
  },
  chart: {
    type: 'timeline',
    table: 'timeline',
    title: 'Working hours around the best time',
    label: 'what',
    start: 'start',
    end: 'end',
    lane: 'name',
    group: 'kind',
  },
  compute: (i) => {
    const year = +i.date.slice(0, 4);
    check(
      year >= TZ_YEARS[0] && year <= TZ_YEARS[1],
      `Time zone rules cover ${TZ_YEARS[0]} to ${TZ_YEARS[1]} only.`,
      'date',
    );
    const len = Math.round(i.duration);
    const d0 = dayNumber(i.date);
    const home = zoneName(i.zone ?? i.people[0].zone)!;
    const lo = (d0 - 4) * DAY;
    const hi = (d0 + i.searchDays + 4) * DAY;
    const ref = clockOf(home, lo, hi, 'zone');
    const from = ref.utc(d0 * DAY);
    const to = ref.utc((d0 + i.searchDays) * DAY);
    const usual =
      i.days === 'custom' ? readDays(i.customDays, 'customDays') : new Set(WEEKS[i.days]);

    const seen = new Set<string>();
    const team = i.people.map((p) => {
      const zone = zoneName(p.zone)!;
      const named = tidy(p.name) || cityOf(zone);
      let name = named;
      for (let n = 2; seen.has(name.toLowerCase()); n++) name = `${named} (${n})`;
      seen.add(name.toLowerCase());
      const a = timeSeconds(p.start ?? i.dayStart);
      const b = timeSeconds(p.end ?? i.dayEnd);
      const span = b > a ? b - a : b - a + DAY;
      const own = tidy(p.days);
      const days = own ? readDays(own, 'people') : usual;
      const clock = clockOf(zone, lo, hi, 'people');
      const shifts: Span[] = [];
      for (let d = d0 - 3; d <= d0 + i.searchDays + 2; d++)
        if (days.has(weekdayOf(d)))
          shifts.push({ start: clock.utc(d * DAY + a), end: clock.utc(d * DAY + a + span) });
      return {
        name,
        zone,
        clock,
        spans: mergeSpans(shifts),
        hours: `${writeTime(a)}–${writeTime(b)}`,
      };
    });

    const step = { m15: 15, m30: 30, m60: 60 }[i.step] * MINUTE;
    const starts = new Set<number>();
    for (let t = from; t < to; t += step) starts.add(t);
    if (i.edges)
      for (const p of team)
        for (const w of p.spans)
          for (const t of [w.start, w.end - len]) if (t >= from && t < to) starts.add(t);

    const cursor = team.map(() => 0);
    const fits = team.map(() => 0);
    const all: Candidate[] = [];
    for (const s of [...starts].sort((x, y) => x - y)) {
      const e = s + len;
      let inside = 0;
      let out = 0;
      let off = 0;
      for (let k = 0; k < team.length; k++) {
        const spans = team[k].spans;
        let c = cursor[k];
        while (c < spans.length && spans[c].end <= s - DAY) c++;
        cursor[k] = c;
        const n = nearest(spans, s, e, c);
        fits[k] = personFit(n.out, i.flex);
        out += n.out;
        if (!n.out) inside++;
        if (n.at >= 0) {
          const w = spans[n.at];
          off += Math.abs(s + e - w.start - w.end) / (w.end - w.start);
        } else off += 10;
      }
      all.push({ s, score: groupFit(fits), inside, out, off });
    }
    const key = (x: number) => Math.round(x * 1e6);
    all.sort(
      (x, y) =>
        key(y.score) - key(x.score) ||
        y.inside - x.inside ||
        x.out - y.out ||
        key(x.off) - key(y.off) ||
        x.s - y.s,
    );
    const picked: Candidate[] = [];
    for (const c of all) {
      if (picked.length === i.limit) break;
      if (i.distinct && picked.some((p) => Math.abs(p.s - c.s) < len)) continue;
      picked.push(c);
    }

    const show = (t: number) => writeDateTime(ref.local(t));
    const top = picked[0];
    const n = team.length;
    const judge = (p: (typeof team)[number], s: number) => {
      const r = nearest(p.spans, s, s + len);
      const w = p.spans[r.at];
      let status = 'Within hours';
      if (r.out) {
        const day = dayOf(p.clock.local(s));
        const works = p.spans.some((x) => dayOf(p.clock.local(x.start)) === day);
        if (
          !w ||
          (!works && r.out >= 6 * HOUR && !p.spans.some((x) => x.start < s + len && x.end > s))
        )
          status = 'Day off';
        else if (s < w.start && s + len > w.end) status = 'Longer than the workday';
        else status = `${writeDuration(r.out)} ${s < w.start ? 'early' : 'late'}`;
      }
      return { out: r.out, status };
    };
    const cell = (p: (typeof team)[number], s: number) => {
      const t = p.clock.local(s);
      const j = judge(p, s);
      return `${short(dayOf(t))} ${writeTime(t)}${j.out ? ` (${j.status.toLowerCase()})` : ''}`;
    };

    const everyone = team.map((p) => {
      const j = judge(p, top.s);
      return {
        name: p.name,
        start: writeDateTime(p.clock.local(top.s)),
        end: writeTime(p.clock.local(top.s + len)),
        zone: zoneTag(p.zone, top.s),
        status: j.status,
      };
    });

    const worst = Math.max(...team.map((p) => nearest(p.spans, top.s, top.s + len).out));

    let common: Span[] = [{ start: from, end: to + len }];
    for (const p of team) common = intersectSpans(common, p.spans);
    common = common.filter((w) => w.start < to);

    const notes: string[] = [];
    const told = new Set<string>();
    for (const p of team) {
      if (told.has(p.zone)) continue;
      told.add(p.zone);
      for (const c of p.clock.changes)
        if (c.utc >= from - 7 * DAY && c.utc < to + 7 * DAY)
          notes.push(`${cityOf(p.zone)}: ${changeText(c)}.`);
    }
    if (top.score === 0 && i.flex > 0)
      notes.unshift(
        'No candidate comes within the stretch limit for anyone. Try other dates or hours.',
      );

    const view = [{ start: top.s - 12 * HOUR, end: top.s + len + 12 * HOUR }];
    let lane = 'Meeting';
    while (seen.has(lane.toLowerCase())) lane += '*';
    const timeline = [
      {
        name: lane,
        what: writeTime(ref.local(top.s)),
        start: show(top.s),
        end: show(top.s + len),
        kind: 'Meeting',
      },
    ];
    for (const p of team)
      for (const w of intersectSpans(p.spans, view))
        timeline.push({
          name: p.name,
          what: p.hours,
          start: show(w.start),
          end: show(w.end),
          kind: 'Working hours',
        });

    const range = (p: (typeof team)[number], s: number) => {
      const t = p.clock.local(s);
      return `${dayLabel(dayOf(t))}, ${writeTime(t)}–${writeTime(p.clock.local(s + len))} ${zoneTag(p.zone, s)}`;
    };

    return {
      best: show(top.s),
      verdict:
        top.inside === n
          ? `Within working hours for all ${n}`
          : `${top.inside} of ${n} within working hours; at most ${writeDuration(worst)} outside`,
      score: top.score,
      inside: top.inside,
      shownIn: home,
      optimal: true,
      ranked: picked.map((c, k) => ({
        rank: k + 1,
        start: show(c.s),
        end: show(c.s + len),
        score: c.score,
        inside: c.inside,
        outside: c.out,
      })),
      local: {
        columns: team.map((p) => p.name),
        labels: picked.map(
          (c, k) => `#${k + 1} ${short(dayOf(ref.local(c.s)))} ${writeTime(ref.local(c.s))}`,
        ),
        rows: picked.map((c) => team.map((p) => cell(p, c.s))),
      },
      everyone,
      share: team.map((p) => `${p.name}: ${range(p, top.s)}`).join('\n'),
      notes,
      overlap: common.map((w) => ({ start: show(w.start), end: show(w.end) })),
      detail: picked.flatMap((c, k) =>
        team.map((p) => {
          const out = nearest(p.spans, c.s, c.s + len).out;
          return {
            rank: k + 1,
            utc: `${writeDateTime(c.s)}Z`,
            name: p.name,
            start: writeDateTime(p.clock.local(c.s)),
            end: writeDateTime(p.clock.local(c.s + len)),
            outside: out,
            fit: round1(personFit(out, i.flex)),
          };
        }),
      ),
      timeline,
    };
  },
  checks: {
    'Suggestions are in score order': (o) =>
      o.ranked.every((r, k) => !k || r.score <= o.ranked[k - 1].score + 1e-6),
    'A full score means everyone is inside hours': (o, i) =>
      o.ranked.every((r) => (r.inside === i.people.length) === (r.outside === 0)),
    'Suggestions do not overlap when asked': (o, i) => {
      const t = o.detail
        .filter((_, k) => k % i.people.length === 0)
        .map((d) => dateTimeSeconds(d.utc.slice(0, -1)))
        .sort((a, b) => a - b);
      return !i.distinct || t.every((x, k) => !k || x - t[k - 1] >= Math.round(i.duration));
    },
  },
  probes: [
    {
      date: '2027-03-22',
      searchDays: 7,
      step: 'm15',
      limit: 20,
      duration: 12 * HOUR,
      people: [
        'America/New_York',
        'Europe/London',
        'Asia/Kolkata',
        'Asia/Kathmandu',
        'Australia/Sydney',
        'Pacific/Chatham',
        'America/Santiago',
        'Asia/Gaza',
        'Africa/Cairo',
        'Pacific/Kiritimati',
        'Pacific/Pago_Pago',
        'Australia/Lord_Howe',
        'Asia/Tokyo',
        'Europe/Berlin',
        'America/St_Johns',
        'Asia/Tehran',
        'America/Havana',
        'Pacific/Auckland',
        'Asia/Beirut',
        'America/Chicago',
      ].map((zone, k) => ({
        zone,
        start: `${String(k).padStart(2, '0')}:10`,
        end: `${String((k + 9) % 24).padStart(2, '0')}:20`,
      })),
    },
    { date: '2025-01-01', searchDays: 7 },
    { date: '2035-12-31', searchDays: 7 },
  ],
  examples: [
    {
      title: 'Team across three continents',
      inputs: {
        people: [
          { name: 'Alex', zone: 'America/New_York', start: '08:00', end: '17:00', days: 'Mon-Thu' },
          { name: 'Freya', zone: 'Europe/London', start: '09:00', end: '17:00' },
          { name: 'Lukas', zone: 'Europe/Berlin', start: '08:30', end: '17:30' },
          { name: 'Ananya', zone: 'Asia/Kolkata', start: '10:00', end: '19:30' },
        ],
        date: '2027-05-12',
      },
      outputs: {
        best: '2027-05-12T08:00',
        score: 100.0,
        inside: 4,
        ranked: [
          { start: '2027-05-12T08:00', score: 100.0, inside: 4, outside: 0 },
          { start: '2027-05-12T09:00', score: 100.0, inside: 4, outside: 0 },
          { start: '2027-05-12T07:00', score: 79.166667, inside: 3, outside: 3600 },
          { start: '2027-05-12T10:00', score: 79.166667, inside: 3, outside: 3600 },
          { start: '2027-05-12T06:00', score: 58.333333, inside: 3, outside: 7200 },
        ],
        everyone: [
          { start: '2027-05-12T08:00' },
          { start: '2027-05-12T13:00' },
          { start: '2027-05-12T14:00' },
          { start: '2027-05-12T17:30' },
        ],
      },
    },
    {
      title: 'Night shift in Manila',
      inputs: {
        people: [
          { name: 'Support', zone: 'Asia/Manila', start: '21:00', end: '06:00' },
          { name: 'Denver office', zone: 'America/Denver' },
        ],
        date: '2027-01-20',
        zone: 'America/Denver',
      },
      outputs: {
        best: '2027-01-20T12:30',
        score: 100.0,
        inside: 2,
        ranked: [
          { start: '2027-01-20T12:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-01-20T11:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-01-20T10:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-01-20T09:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-01-20T13:30', score: 100.0, inside: 2, outside: 0 },
        ],
        everyone: [{ start: '2027-01-21T03:30' }, { start: '2027-01-20T12:30' }],
      },
    },
    {
      title: 'Different weekends',
      inputs: {
        people: [
          { name: 'Noa', zone: 'Asia/Jerusalem', days: 'Sun-Thu' },
          { name: 'Tom', zone: 'Europe/Paris' },
        ],
        date: '2027-06-04',
        searchDays: 4,
        zone: 'Europe/Paris',
        days: 'custom',
        customDays: 'Mon-Fri',
      },
      outputs: {
        best: '2027-06-07T11:30',
        score: 100.0,
        inside: 2,
        ranked: [
          { start: '2027-06-07T11:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-06-07T12:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-06-07T10:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-06-07T13:30', score: 100.0, inside: 2, outside: 0 },
          { start: '2027-06-07T09:30', score: 100.0, inside: 2, outside: 0 },
        ],
        everyone: [{ start: '2027-06-07T12:30' }, { start: '2027-06-07T11:30' }],
      },
    },
    {
      title: 'No shared hours',
      inputs: {
        people: [{ zone: 'America/Los_Angeles' }, { zone: 'Asia/Singapore' }],
        date: '2027-08-18',
        duration: 1800,
        step: 'm60',
        edges: false,
      },
      outputs: {
        best: '2027-08-18T17:00',
        score: 70.833333,
        inside: 0,
        ranked: [
          { start: '2027-08-18T17:00', score: 70.833333, inside: 0, outside: 5400 },
          { start: '2027-08-18T18:00', score: 62.5, inside: 1, outside: 5400 },
          { start: '2027-08-18T16:00', score: 50.0, inside: 1, outside: 7200 },
          { start: '2027-08-18T19:00', score: 37.5, inside: 1, outside: 9000 },
          { start: '2027-08-18T15:00', score: 25.0, inside: 1, outside: 10800 },
        ],
        everyone: [{ start: '2027-08-18T17:00' }, { start: '2027-08-19T08:00' }],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        people: [{ zone: 'UTC', days: 'Someday' }, { zone: 'Asia/Tokyo' }],
        date: '2027-05-12',
      },
      message: 'not a weekday',
    },
  ],
});

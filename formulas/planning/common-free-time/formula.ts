import {
  check,
  DAY,
  dateTimeSeconds,
  defineFormula,
  f,
  HOUR,
  MINUTE,
  plural,
  refuse,
  timeSeconds,
  writeDateTime,
  writeDuration,
} from 'formulast';
import {
  intersectSpans,
  mergeSpans,
  type Span,
  subtractSpans,
  weekdayOf,
} from 'formulast/lib/clock';
import { inYears, nameKey, spanLabel, tidy, whole } from '../_shared/w2-calendars-time';
import { findSlots, type Slot } from './slots';

const MOST_PEOPLE = 40;
const MOST_DAYS = 62;
const SHOWN = 100;
const DRAWN = 300;

const WEEKS: Record<string, number[]> = {
  monFri: [0, 1, 2, 3, 4],
  sunThu: [6, 0, 1, 2, 3],
  monSat: [0, 1, 2, 3, 4, 5],
  weekend: [5, 6],
  every: [0, 1, 2, 3, 4, 5, 6],
};
const SHORT = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Reads "Mon, Wed-Fri" into weekday numbers. */
function readDays(text: string): number[] {
  const one = (w: string) => {
    const i = w.length >= 3 ? SHORT.indexOf(w.slice(0, 3)) : -1;
    const full = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][i];
    if (i < 0 || !(full.startsWith(w) || ['tues', 'thur', 'thurs'].includes(w)))
      refuse(`"${w.slice(0, 20)}" is not a weekday. Write days like Mon, Wed-Fri.`, 'customDays');
    return i;
  };
  const days = new Set<number>();
  for (const part of text
    .toLowerCase()
    .replace(/\s*(-|–|—|\bto\b)\s*/g, '-')
    .split(/[\s,;/]+|\band\b/)) {
    if (!part) continue;
    const ends = part.split('-');
    check(ends.length <= 2, 'Write a range of days like Mon-Thu.', 'customDays');
    const a = one(ends[0]);
    const b = one(ends[ends.length - 1]);
    for (let d = a; ; d = (d + 1) % 7) {
      days.add(d);
      if (d === b) break;
    }
  }
  check(days.size, 'Name at least one weekday, such as Mon, Wed.', 'customDays');
  return [...days];
}

/** "A", "A and B", "A, B, and 3 others". */
function andList(list: string[], join = 'and'): string {
  const shown = list.length > 4 ? [...list.slice(0, 3), `${list.length - 3} others`] : list;
  if (shown.length < 3) return shown.join(` ${join} `);
  return `${shown.slice(0, -1).join(', ')}, ${join} ${shown[shown.length - 1]}`;
}

const total = (spans: Span[]) => spans.reduce((t, s) => t + s.end - s.start, 0);
const names = (label: string) => f.text({ label, maxLength: 40 });

const busyOn = (day: string, person: string, a: string, b: string) => ({
  person,
  start: `${day}T${a}`,
  end: `${day}T${b}`,
});

export default defineFormula({
  title: 'Common free time',
  summary: 'Finds the times when everyone in a group, or a quorum of them, is free to meet.',
  about:
    'List when each person is busy and the stretch of time to search. Anyone named under People who has no busy times counts as free throughout. Slots fall inside working hours and last at least as long as you need. With a quorum, the same group must be free for the whole slot. Slots are taken earliest first and never overlap: each starts at the first workable moment and runs until someone in that group becomes busy or working hours end. Working hours that end before they start run overnight and belong to the day they begin; equal start and end times open the full 24 hours. All times share one clock, with no time zone conversion. Searches cover up to 62 days and 40 people.',
  tags: [
    'find a time',
    'availability',
    'free busy',
    'meeting scheduler',
    'when is everyone free',
    'mutual availability',
    'quorum',
    'calendar scheduling',
    'schedule',
  ],
  inputs: {
    busy: f.table({
      label: 'Busy times',
      help: 'One row per commitment. Leave both times empty for someone who is free throughout.',
      max: 200,
      default: [],
      columns: {
        person: names('Person'),
        start: f.optional(f.datetime({ label: 'Busy from' })),
        end: f.optional(f.datetime({ label: 'Busy until' })),
      },
    }),
    people: f.list({
      label: 'People',
      help: 'One name per line. Add anyone with no busy time here; people with busy times are included anyway.',
      of: names('Name'),
      max: MOST_PEOPLE,
      default: [],
    }),
    from: f.datetime({ label: 'Search from' }),
    to: f.datetime({ label: 'Search until' }),
    duration: f.duration({
      label: 'Time needed',
      min: MINUTE,
      max: 7 * DAY,
      default: 30 * MINUTE,
    }),
    quorum: f.optional(
      f.integer({
        label: 'Quorum',
        help: 'How many people must be free. Leave empty to require everyone.',
        min: 1,
        max: MOST_PEOPLE,
      }),
    ),
    dayStart: f.time({ label: 'Working hours start', default: '09:00' }),
    dayEnd: f.time({
      label: 'Working hours end',
      help: 'An end before the start runs overnight. Match the start for all 24 hours.',
      default: '17:00',
    }),
    days: f.choice({
      label: 'Working days',
      default: 'monFri',
      options: {
        monFri: 'Monday to Friday',
        sunThu: 'Sunday to Thursday',
        monSat: 'Monday to Saturday',
        weekend: 'Saturday and Sunday',
        every: 'Every day',
        custom: 'Other days',
      },
    }),
    customDays: f.text({
      label: 'Which days',
      help: 'Such as Mon, Wed, Thu or Tue-Sat.',
      maxLength: 100,
      default: 'Mon, Wed, Fri',
      when: { days: 'custom' },
    }),
    required: f.list({
      label: 'Must attend',
      help: 'One name per line. With a quorum, these people have to be free in every slot. If they outnumber the quorum, all of them are still needed.',
      of: names('Name'),
      max: MOST_PEOPLE,
      default: [],
      advanced: true,
    }),
    buffer: f.duration({
      label: 'Buffer around busy times',
      help: 'Kept clear before and after each commitment.',
      min: 0,
      max: 4 * HOUR,
      default: 0,
      advanced: true,
    }),
    order: f.choice({
      label: 'List slots',
      options: {
        earliest: 'Earliest first',
        longest: 'Longest first',
        fullest: 'Most people first',
      },
      default: 'earliest',
      advanced: true,
    }),
  },
  outputs: {
    earliest: f.optional(f.datetime({ label: 'Earliest free time' })),
    count: f.integer({ label: 'Free slots' }),
    note: f.optional(f.text({ label: 'Note' })),
    freeTotal: f.duration({ label: 'Total common free time' }),
    longest: f.optional(f.duration({ label: 'Longest slot' })),
    attendance: f.text({ label: 'Attendance' }),
    slots: f.table({
      label: 'Slots',
      max: SHOWN,
      columns: {
        start: f.datetime({ label: 'Start' }),
        end: f.datetime({ label: 'End' }),
        length: f.duration({ label: 'Length' }),
        latestStart: f.datetime({ label: 'Latest start' }),
        available: f.integer({ label: 'Free' }),
        who: f.text({ label: 'Who is free' }),
        missing: f.optional(f.text({ label: 'Missing' })),
      },
    }),
    perPerson: f.table({
      label: 'Each person',
      columns: {
        person: f.text({ label: 'Person' }),
        busy: f.duration({ label: 'Busy' }),
        free: f.duration({ label: 'Free' }),
        longestFree: f.duration({ label: 'Longest free stretch' }),
      },
    }),
    share: f.code({ label: 'Slots to share', maxLength: 50000 }),
    needed: f.hidden(f.integer({ label: 'People needed' })),
    group: f.hidden(f.integer({ label: 'People in the group' })),
    timeline: f.hidden(
      f.table({
        label: 'Timeline',
        max: DRAWN,
        columns: {
          lane: f.text({ label: 'Who' }),
          what: f.text({ label: 'What' }),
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
    title: 'Availability',
    label: 'what',
    start: 'start',
    end: 'end',
    lane: 'lane',
    group: 'kind',
  },
  compute: (i) => {
    inYears(i.from, 'from');
    inYears(i.to, 'to');
    const lo = dateTimeSeconds(i.from);
    const hi = dateTimeSeconds(i.to);
    check(hi > lo, 'The search must end after it starts.', 'to');
    check(hi - lo <= MOST_DAYS * DAY, `Search at most ${MOST_DAYS} days at a time.`, 'to');
    const length = whole(i.duration);
    const pad = whole(i.buffer);

    const index = new Map<string, number>();
    const who: string[] = [];
    const taken: Span[][] = [];
    const add = (raw: string, field: string) => {
      const name = tidy(raw);
      check(name, 'Give every person a name.', field);
      const key = nameKey(name);
      let p = index.get(key);
      if (p === undefined) {
        p = who.length;
        check(p < MOST_PEOPLE, `Compare at most ${MOST_PEOPLE} people.`, field);
        index.set(key, p);
        who.push(name);
        taken.push([]);
      }
      return p;
    };
    for (const raw of i.people) {
      check(!index.has(nameKey(raw)), `${tidy(raw)} is listed twice.`, 'people');
      add(raw, 'people');
    }
    i.busy.forEach((b, r) => {
      const p = add(b.person, 'busy');
      if (b.start === null && b.end === null) return;
      check(
        b.start !== null && b.end !== null,
        `Row ${r + 1} needs both a start and an end.`,
        'busy',
      );
      const start = dateTimeSeconds(b.start);
      const end = dateTimeSeconds(b.end);
      check(end > start, `Row ${r + 1}: busy time must end after it starts.`, 'busy');
      taken[p].push({ start: start - pad, end: end + pad });
    });
    check(who.length, 'Add at least one person or busy time.', 'busy');
    const asked = i.quorum ?? who.length;
    check(
      asked <= who.length,
      `The quorum is ${asked} but the group has only ${plural(who.length, 'person', 'people')}.`,
      'quorum',
    );
    const must = who.map(() => false);
    for (const raw of i.required) {
      const p = index.get(nameKey(raw));
      check(p !== undefined, `${tidy(raw)} is not in the group.`, 'required');
      must[p] = true;
    }
    const required = who.map((_, p) => p).filter((p) => must[p]);
    // Everyone who must attend counts, even past the quorum.
    const need = Math.max(asked, required.length);

    const work = new Set(i.days === 'custom' ? readDays(i.customDays) : WEEKS[i.days]);
    const a = timeSeconds(i.dayStart);
    const b = timeSeconds(i.dayEnd);
    const shift = b > a ? b - a : b - a + DAY;
    const shifts: Span[] = [];
    for (let d = Math.floor(lo / DAY) - 1; d * DAY < hi; d++)
      if (work.has(weekdayOf(d))) shifts.push({ start: d * DAY + a, end: d * DAY + a + shift });
    const open = intersectSpans(shifts, [{ start: lo, end: hi }]);
    const openTotal = total(open);

    const blocked = taken.map((t) => intersectSpans(mergeSpans(t), open));
    const free = blocked.map((t) => subtractSpans(open, t));

    // Walk each person's spans alongside the windows.
    const next = free.map(() => 0);
    const found: Slot[] = [];
    for (const w of open) {
      if (w.end - w.start < length) continue;
      const inside = free.map((spans, p) => {
        let k = next[p];
        while (k < spans.length && spans[k].end <= w.start) k++;
        const mine: Span[] = [];
        while (k < spans.length && spans[k].start < w.end) mine.push(spans[k++]);
        next[p] = k;
        return mine;
      });
      for (const s of findSlots(w, inside, need, length, must)) found.push(s);
    }

    const size = (s: Span) => s.end - s.start;
    const sorted = found.slice();
    if (i.order === 'longest') sorted.sort((x, y) => size(y) - size(x) || x.start - y.start);
    if (i.order === 'fullest')
      sorted.sort((x, y) => y.who.length - x.who.length || x.start - y.start);
    const shown = sorted.slice(0, SHOWN);
    const list = (ids: number[]) => ids.map((p) => who[p]).join(', ');

    let note: string | null = null;
    if (!open.length) note = 'No working hours fall inside the search window.';
    else if (!found.length) {
      const most = Math.max(...open.map(size));
      const none = `No ${writeDuration(length)} stretch has`;
      const called = (ids: number[], join?: string) =>
        andList(
          ids.map((p) => who[p]),
          join,
        );
      if (most < length)
        note = `The longest stretch of working hours here is ${writeDuration(most)}.`;
      else if (who.length === 1) note = `${none} ${who[0]} free.`;
      else if (need === who.length) note = `${none} everyone free.`;
      else if (!required.length) note = `${none} ${need} of ${who.length} people free.`;
      else {
        const fits = (spans: Span[]) => spans.some((s) => size(s) >= length);
        const stuck = required.filter((p) => !fits(free[p]));
        const group = called(required);
        if (stuck.length)
          note = `${none} ${called(stuck, 'or')} free. ${stuck.length > 1 ? 'They' : who[stuck[0]]} must attend.`;
        else if (!fits(required.reduce((both, p) => intersectSpans(both, free[p]), open)))
          note = `${none} ${group} free together. They must all attend.`;
        else note = `${none} ${need} of ${who.length} people free, including ${group}.`;
      }
    } else if (found.length > SHOWN) note = `Showing the first ${SHOWN} of ${found.length} slots.`;

    const timeline: { lane: string; what: string; start: string; end: string; kind: string }[] = [];
    const draw = (lane: string, what: string, kind: string, s: Span) => {
      if (timeline.length < DRAWN)
        timeline.push({
          lane,
          what,
          kind,
          start: writeDateTime(s.start),
          end: writeDateTime(s.end),
        });
    };
    const lane = need === who.length ? 'Everyone' : `Quorum of ${need}`;
    for (const s of found.slice(0, SHOWN))
      draw(lane, need === who.length ? 'Free' : `${s.who.length} free`, 'Common free time', s);
    who.forEach((name, p) => {
      const label = nameKey(name) === nameKey(lane) ? `${name} (person)` : name;
      for (const s of blocked[p]) draw(label, 'Busy', 'Busy', s);
    });

    const lines: string[] = [];
    let used = 0;
    for (const s of shown.slice(0, 50)) {
      const line = `${spanLabel(s.start, s.end)} (${writeDuration(size(s))})${s.who.length < who.length ? `: ${list(s.who)}` : ''}`;
      used += line.length + 1;
      if (used > 50000) break;
      lines.push(line);
    }

    return {
      earliest: found.length ? writeDateTime(found[0].start) : null,
      count: found.length,
      note,
      freeTotal: total(found),
      longest: found.length ? Math.max(...found.map(size)) : null,
      attendance:
        need === who.length
          ? who.length === 1
            ? '1 person'
            : `All ${who.length} people`
          : `${need} of ${who.length} people`,
      needed: need,
      group: who.length,
      slots: shown.map((s) => {
        const here = new Set(s.who);
        const away = who.map((_, p) => p).filter((p) => !here.has(p));
        return {
          start: writeDateTime(s.start),
          end: writeDateTime(s.end),
          length: size(s),
          latestStart: writeDateTime(s.end - length),
          available: s.who.length,
          who: list(s.who),
          missing: away.length ? list(away) : null,
        };
      }),
      perPerson: who.map((person, p) => {
        const off = total(free[p]);
        return {
          person,
          busy: openTotal - off,
          free: off,
          longestFree: free[p].reduce((m, s) => Math.max(m, size(s)), 0),
        };
      }),
      share: lines.join('\n'),
      timeline,
    };
  },
  checks: {
    'Slots are long enough and inside the window': (o, i) =>
      o.slots.every(
        (s) =>
          s.length >= whole(i.duration) &&
          dateTimeSeconds(s.end) - dateTimeSeconds(s.start) === s.length &&
          dateTimeSeconds(s.start) >= dateTimeSeconds(i.from) &&
          dateTimeSeconds(s.end) <= dateTimeSeconds(i.to),
      ),
    'Every slot meets the quorum': (o) =>
      o.slots.every((s) => s.available >= o.needed && s.available <= o.group),
    'Slots never overlap': (o) => {
      const s = o.slots.map((x) => [dateTimeSeconds(x.start), dateTimeSeconds(x.end)]);
      s.sort((x, y) => x[0] - y[0]);
      return s.every((x, k) => !k || x[0] >= s[k - 1][1]);
    },
  },
  probes: [
    {
      from: '2027-03-01T00:00',
      to: '2027-05-02T00:00',
      dayStart: '00:00',
      dayEnd: '00:00',
      days: 'every',
      quorum: 20,
      duration: 600,
      people: Array.from({ length: 40 }, (_, k) => `P${k}`),
      busy: Array.from({ length: 200 }, (_, k) => ({
        person: `P${k % 40}`,
        start: writeDateTime(dateTimeSeconds('2027-03-01T00:00') + k * 26000),
        end: writeDateTime(dateTimeSeconds('2027-03-01T00:00') + k * 26000 + 40000),
      })),
    },
    {
      from: '2027-03-01T00:00',
      to: '2027-05-02T00:00',
      dayStart: '08:00',
      dayEnd: '20:00',
      days: 'every',
      quorum: 3,
      duration: 60,
      busy: [],
      people: Array.from({ length: 40 }, (_, k) => `P${k}`),
    },
  ],
  examples: [
    {
      title: 'Design review for four',
      inputs: {
        people: ['Leo'],
        busy: [
          busyOn('2027-04-13', 'Maya', '09:00', '10:30'),
          busyOn('2027-04-13', 'Maya', '14:00', '15:00'),
          busyOn('2027-04-13', 'Jonas', '10:00', '11:30'),
          busyOn('2027-04-13', 'Jonas', '13:00', '14:00'),
          busyOn('2027-04-13', 'Priya', '12:15', '13:00'),
          busyOn('2027-04-13', 'Priya', '15:00', '15:45'),
        ],
        from: '2027-04-13T09:00',
        to: '2027-04-13T17:00',
        duration: 45 * MINUTE,
      },
      outputs: {
        earliest: '2027-04-13T11:30',
        count: 2,
        freeTotal: 2 * HOUR,
        longest: 75 * MINUTE,
        group: 4,
        slots: [
          { start: '2027-04-13T11:30', end: '2027-04-13T12:15', available: 4 },
          {
            start: '2027-04-13T15:45',
            end: '2027-04-13T17:00',
            latestStart: '2027-04-13T16:15',
            who: 'Leo, Maya, Jonas, Priya',
          },
        ],
      },
    },
    {
      title: 'Any three of four over two days',
      inputs: {
        busy: [
          busyOn('2027-04-13', 'Ana', '09:00', '12:00'),
          busyOn('2027-04-13', 'Ben', '11:00', '13:00'),
          busyOn('2027-04-13', 'Chen', '12:00', '17:00'),
          busyOn('2027-04-14', 'Ana', '09:00', '17:00'),
          busyOn('2027-04-14', 'Ben', '09:00', '14:00'),
          { person: 'Dara' },
        ],
        from: '2027-04-13T08:00',
        to: '2027-04-14T18:00',
        duration: HOUR,
        quorum: 3,
      },
      outputs: {
        earliest: '2027-04-13T09:00',
        count: 3,
        slots: [
          {
            start: '2027-04-13T09:00',
            end: '2027-04-13T11:00',
            who: 'Ben, Chen, Dara',
            missing: 'Ana',
          },
          { start: '2027-04-13T13:00', end: '2027-04-13T17:00', who: 'Ana, Ben, Dara' },
          { start: '2027-04-14T14:00', end: '2027-04-14T17:00', who: 'Ben, Chen, Dara' },
        ],
      },
    },
    {
      title: 'Overnight on-call handover',
      inputs: {
        busy: [
          { person: 'Sam', start: '2027-06-04T22:00', end: '2027-06-05T01:00' },
          busyOn('2027-06-05', 'Ines', '03:00', '06:00'),
        ],
        from: '2027-06-04T18:00',
        to: '2027-06-05T12:00',
        dayStart: '22:00',
        dayEnd: '06:00',
        days: 'custom',
        customDays: 'Fri, Sat',
        duration: HOUR,
        buffer: 15 * MINUTE,
      },
      outputs: {
        earliest: '2027-06-05T01:15',
        count: 1,
        slots: [{ start: '2027-06-05T01:15', end: '2027-06-05T02:45' }],
      },
    },
    {
      title: 'No time works for both',
      inputs: {
        busy: [
          busyOn('2027-09-20', 'Ola', '09:00', '13:00'),
          busyOn('2027-09-20', 'Raj', '12:30', '17:00'),
        ],
        from: '2027-09-20T09:00',
        to: '2027-09-20T17:00',
      },
      outputs: { earliest: null, count: 0, freeTotal: 0, slots: [] },
    },
  ],
  refusals: [
    {
      inputs: { people: ['A', 'B'], from: '2027-04-13T09:00', to: '2027-04-13T17:00', quorum: 3 },
      message: 'quorum',
    },
    {
      inputs: {
        busy: [busyOn('2027-04-13', 'A', '11:00', '10:00')],
        from: '2027-04-13T09:00',
        to: '2027-04-13T17:00',
      },
      message: 'end after it starts',
    },
  ],
});

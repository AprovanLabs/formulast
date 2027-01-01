import {
  check,
  DAY,
  dateTimeSeconds,
  dayNumber,
  defineFormula,
  f,
  fromDayNumber,
  HOUR,
  MINUTE,
  refuse,
  writeDateTime,
  writeDuration,
  writeTime,
} from 'formulast';
import { weekdayOf } from 'formulast/lib/clock';
import { offsetAt, TZ_SOURCE, TZ_YEARS, toUtc, zoneName } from 'formulast/lib/zones';
import { dayLabel, resolveLocal, tidy, zoneTag } from '../_shared/w2-calendars-zones';
import { clean, digest, type Entry, stamp, writeCalendar } from './ical';
import {
  expand,
  extent,
  PATTERNS,
  type Pattern,
  type Rule,
  ruleText,
  ruleWords,
  skips,
} from './repeat';

const MOST = 50;
const PREVIEW = 200;
const REPEATING = ['daily', 'weekdays', 'weekly', 'biweekly', 'monthly', 'monthlyNth', 'yearly'];
const STEPPED = ['daily', 'weekly', 'monthly', 'monthlyNth', 'yearly'];

const title = () => f.text({ label: 'Title', maxLength: 120 });
const extras = () => ({
  location: f.optional(f.text({ label: 'Location', maxLength: 120 })),
  description: f.optional(f.text({ label: 'Description', maxLength: 1000 })),
});

interface Item {
  title: string;
  allDay: boolean;
  start: number;
  end: number;
  location: string;
  description: string;
  field: string;
  open?: boolean;
}

const when = (s: number, allDay: boolean) =>
  `${dayLabel(Math.floor(s / DAY))} ${fromDayNumber(Math.floor(s / DAY)).slice(0, 4)}${allDay ? '' : `, ${writeTime(s)}`}`;

export default defineFormula({
  title: 'Calendar file',
  summary: 'Writes an .ics calendar file from timed and all-day events, ready to import.',
  about:
    'List events to get an iCalendar file that Google Calendar, Apple Calendar, Outlook, and most other calendars import. Without a time zone, times float and happen at the same clock time wherever the file is opened. With one, the file carries that zone’s daylight saving rules (2025 to 2035). All-day events include their last day. Repeats apply to every event unless you set them per event under More options. As the standard requires, a monthly repeat on the 29th to 31st skips shorter months. Event IDs come from each event’s content, so importing the same file twice does not duplicate events in most calendars. Up to 50 events per file.',
  tags: [
    'ics generator',
    'icalendar',
    'create ics file',
    'ical',
    'how to make an ics file',
    'add to calendar',
    'recurring events',
    'rrule',
    'calendar',
  ],
  sources: [
    {
      title: 'RFC 5545: Internet Calendaring and Scheduling Core Object Specification (iCalendar)',
      url: 'https://www.rfc-editor.org/rfc/rfc5545',
    },
    TZ_SOURCE,
  ],
  inputs: {
    events: f.table({
      label: 'Timed events',
      help: 'An empty end uses the default length.',
      max: MOST,
      default: [],
      columns: {
        title: title(),
        start: f.datetime({ label: 'Starts' }),
        end: f.optional(f.datetime({ label: 'Ends' })),
        ...extras(),
      },
    }),
    allDay: f.table({
      label: 'All-day events',
      help: 'Leave the last day empty for a one-day event.',
      max: MOST,
      default: [],
      columns: {
        title: title(),
        start: f.date({ label: 'First day' }),
        end: f.optional(f.date({ label: 'Last day' })),
        ...extras(),
      },
    }),
    zone: f.optional(f.zone({ label: 'Time zone', help: 'Leave empty for floating local times.' })),
    name: f.optional(f.text({ label: 'Calendar name', maxLength: 80 })),
    repeat: f.choice({ label: 'Repeat', options: PATTERNS, default: 'none' }),
    every: f.integer({
      label: 'Repeat every',
      help: 'For example 3 with weekly means every third week.',
      min: 1,
      max: 99,
      default: 1,
      when: { repeat: STEPPED },
    }),
    ends: f.choice({
      label: 'Repeat ends',
      options: { count: 'After a number of times', until: 'On a date', never: 'Never' },
      default: 'count',
      when: { repeat: REPEATING },
    }),
    count: f.integer({
      label: 'Number of times',
      min: 1,
      max: 1000,
      default: 10,
      when: { repeat: REPEATING, ends: 'count' },
    }),
    until: f.optional(
      f.date({
        label: 'Last date',
        help: 'Repeats may start on this date but not after.',
        when: { repeat: REPEATING, ends: 'until' },
      }),
    ),
    length: f.duration({
      label: 'Default length',
      min: MINUTE,
      max: DAY,
      default: HOUR,
      advanced: true,
    }),
    perEvent: f.table({
      label: 'Settings for single events',
      help: 'Match an event by its title. Empty cells keep the settings above. With its own repeat, give times or a last date, or neither to repeat forever.',
      max: MOST,
      default: [],
      advanced: true,
      columns: {
        event: f.text({ label: 'Event title', maxLength: 120 }),
        zone: f.optional(f.zone({ label: 'Time zone' })),
        repeat: f.choice({
          label: 'Repeat',
          options: { same: 'As above', ...PATTERNS },
          default: 'same',
        }),
        count: f.optional(f.integer({ label: 'Times', min: 1, max: 1000 })),
        until: f.optional(f.date({ label: 'Last date' })),
      },
    }),
  },
  outputs: {
    eventCount: f.integer({ label: 'Events in the file' }),
    firstDate: f.date({ label: 'First event' }),
    lastDate: f.optional(f.date({ label: 'Last occurrence' })),
    occurrences: f.optional(
      f.integer({ label: 'Occurrences in all', help: 'Counting every repeat.' }),
    ),
    notes: f.list({ label: 'Notes', of: f.text({ label: 'Note' }), max: 300 }),
    file: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
    listing: f.table({
      label: 'Events',
      columns: {
        title: f.text({ label: 'Title' }),
        starts: f.text({ label: 'Starts' }),
        ends: f.text({ label: 'Ends' }),
        zone: f.optional(f.text({ label: 'Time zone' })),
        repeats: f.optional(f.text({ label: 'Repeats' })),
      },
    }),
    details: f.hidden(
      f.table({
        label: 'Event details',
        columns: {
          uid: f.text({ label: 'UID' }),
          title: f.text({ label: 'Title' }),
          allDay: f.boolean({ label: 'All day' }),
          start: f.text({ label: 'Start' }),
          end: f.text({ label: 'End (exclusive)' }),
          length: f.optional(f.duration({ label: 'Elapsed length' })),
          zone: f.optional(f.text({ label: 'Time zone' })),
          rrule: f.optional(f.text({ label: 'RRULE' })),
          location: f.optional(f.text({ label: 'Location' })),
          description: f.optional(f.text({ label: 'Description' })),
        },
      }),
    ),
    preview: f.hidden(
      f.table({
        label: 'Preview',
        max: PREVIEW,
        columns: {
          at: f.date({ label: 'Date' }),
          title: f.text({ label: 'Title' }),
          kind: f.text({ label: 'Kind' }),
        },
      }),
    ),
  },
  chart: {
    type: 'calendar',
    table: 'preview',
    date: 'at',
    label: 'title',
    group: 'kind',
    title: 'Preview',
  },
  compute: (i) => {
    const total = i.events.length + i.allDay.length;
    check(total > 0, 'Add at least one event.', 'events');
    check(total <= MOST, `Put at most ${MOST} events in one file.`, 'allDay');
    const inRange = (t: string, field: string) =>
      check(t >= '1900' && t < '2201', 'Use dates from 1900 to 2200.', field);
    const named = (t: string, field: string, r: number) => {
      const s = tidy(clean(t));
      check(s, `Row ${r + 1} needs a title.`, field);
      return s;
    };
    const more = (e: { location: string | null; description: string | null }) => ({
      location: tidy(clean(e.location)),
      description: clean(e.description).replace(/\r\n?/g, '\n'),
    });
    const items: Item[] = [
      ...i.events.map((e, r) => {
        const t = named(e.title, 'events', r);
        inRange(e.start, 'events');
        const start = dateTimeSeconds(e.start);
        if (e.end !== null) inRange(e.end, 'events');
        const end = e.end === null ? start + Math.round(i.length) : dateTimeSeconds(e.end);
        check(end > start, `"${t}" must end after it starts.`, 'events');
        return {
          title: t,
          allDay: false,
          start,
          end,
          field: 'events',
          open: e.end === null,
          ...more(e),
        };
      }),
      ...i.allDay.map((e, r) => {
        const t = named(e.title, 'allDay', r);
        inRange(e.start, 'allDay');
        if (e.end !== null) inRange(e.end, 'allDay');
        const a = dayNumber(e.start);
        const b = e.end === null ? a : dayNumber(e.end);
        check(b >= a, `The last day of "${t}" is before its first day.`, 'allDay');
        return {
          title: t,
          allDay: true,
          start: a * DAY,
          end: (b + 1) * DAY,
          field: 'allDay',
          ...more(e),
        };
      }),
    ];

    let shared: Rule | null = null;
    if (i.repeat !== 'none') {
      if (i.ends === 'until') check(i.until, 'Choose the last date for the repeats.', 'until');
      shared = {
        pattern: i.repeat,
        every: STEPPED.includes(i.repeat) ? i.every : 1,
        count: i.ends === 'count' ? i.count : null,
        until: i.ends === 'until' ? dayNumber(i.until!) : null,
      };
    }

    const key = (t: string) => tidy(clean(t)).toLowerCase();
    const known = new Set(items.map((e) => key(e.title)));
    const own = new Map<string, { zone: string | null; rule: Rule | null | undefined }>();
    for (const o of i.perEvent) {
      const k = key(o.event);
      check(known.has(k), `No event is titled "${tidy(o.event)}".`, 'perEvent');
      check(!own.has(k), `"${tidy(o.event)}" has two rows of settings.`, 'perEvent');
      check(
        o.count === null || o.until === null,
        `Give "${tidy(o.event)}" a number of times or a last date, not both.`,
        'perEvent',
      );
      const stop = { count: o.count, until: o.until === null ? null : dayNumber(o.until) };
      const bounded = o.count !== null || o.until !== null;
      let rule: Rule | null | undefined;
      if (o.repeat === 'same') {
        if (bounded) {
          check(shared, `Choose how "${tidy(o.event)}" repeats.`, 'perEvent');
          rule = { ...shared, ...stop };
        }
      } else if (o.repeat === 'none') {
        check(!bounded, `Choose how "${tidy(o.event)}" repeats.`, 'perEvent');
        rule = null;
      } else rule = { pattern: o.repeat as Exclude<Pattern, 'none'>, every: 1, ...stop };
      own.set(k, { zone: o.zone, rule });
    }

    const notes: string[] = [];
    const used = new Map<string, number>();
    const entries: Entry[] = [];
    const listing = [];
    const details = [];
    const marks: { at: number; title: string; kind: string }[] = [];
    let occurrences: number | null = 0;
    let lastDay = -Infinity;
    let firstDay = Infinity;
    const each = Math.max(1, Math.min(60, Math.floor(PREVIEW / total)));
    let cut = false;
    let budget = 3000;
    const zones = new Set<string>();

    for (const e of items) {
      const o = own.get(key(e.title));
      const rule = o && o.rule !== undefined ? o.rule : shared;
      const ruleField = o && o.rule !== undefined ? 'perEvent' : 'repeat';
      const picked = o?.zone ?? i.zone;
      const zone = !e.allDay && picked ? zoneName(picked)! : null;
      const day = Math.floor(e.start / DAY);
      const write = (s: number) => (e.allDay ? fromDayNumber(s / DAY) : writeDateTime(s));
      const start = write(e.start);
      let length: number | undefined;
      let elapsed: number | null = e.allDay ? null : e.end - e.start;
      let endTag = '';
      if (zone) {
        const a = resolveLocal(start, zone, false, e.field);
        if (a.note) notes.push(`${e.title}: ${a.note}`);
        let stop: number;
        if (e.open) {
          // The default length is elapsed time.
          const len = e.end - e.start;
          stop = a.utc + len;
          e.end = stop + offsetAt(zone, stop, e.field);
          const wall = write(e.end);
          const b =
            +wall.slice(0, 4) <= TZ_YEARS[1] ? resolveLocal(wall, zone, false, e.field) : null;
          if (b?.utc === stop) {
            if (b.note) notes.push(`${e.title}: ${b.note}`);
          } else {
            // A clock time would be read as another instant, or lies past the supported years.
            length = len;
            if (b) {
              endTag = ` ${zoneTag(zone, stop)}`;
              notes.push(
                `${e.title}: ends at ${writeTime(e.end)}${endTag}, after clocks go back. The file gives its length, ${writeDuration(len)}, so that calendars read it correctly.`,
              );
            }
          }
        } else {
          const b = resolveLocal(write(e.end), zone, false, e.field);
          if (b.note) notes.push(`${e.title}: ${b.note}`);
          stop = b.utc;
        }
        check(
          stop > a.utc,
          `"${e.title}" ends before it starts once the clock change is applied.`,
          e.field,
        );
        elapsed = stop - a.utc;
        if (rule && offsetAt(zone, a.utc) !== offsetAt(zone, stop))
          notes.push(
            `${e.title}: the first occurrence spans a clock change, so calendars may keep its elapsed length for later ones.`,
          );
        if (zone !== 'UTC') zones.add(zone);
        check(zones.size <= 10, 'Use at most 10 time zones in one file.', 'perEvent');
      }

      const end = write(e.end);
      const span = e.allDay ? Math.min(31, each, (e.end - e.start) / DAY) : 1;
      const room = Math.floor(each / span);
      let rrule: string | undefined;
      let days = [day];
      if (rule) {
        if (rule.pattern === 'weekdays' && weekdayOf(day) > 4)
          refuse(
            `"${e.title}" starts on a weekend. Start a weekday repeat on Monday to Friday.`,
            ruleField,
          );
        check(
          rule.until === null || rule.until >= day,
          `The repeats of "${e.title}" end before it starts.`,
          ruleField === 'repeat' ? 'until' : ruleField,
        );
        rrule = ruleText(rule, day);
        if (rule.until !== null) {
          const u = rule.until;
          if (e.allDay) rrule += `;UNTIL=${stamp(fromDayNumber(u))}`;
          else if (!zone) rrule += `;UNTIL=${stamp(writeDateTime(u * DAY + DAY - 1))}`;
          else {
            const stop = writeDateTime(u * DAY + DAY - 1);
            check(
              +stop.slice(0, 4) <= TZ_YEARS[1],
              `With a time zone, repeats must end by ${TZ_YEARS[1]}.`,
              ruleField === 'repeat' ? 'until' : ruleField,
            );
            rrule += `;UNTIL=${stamp(writeDateTime(toUtc(stop, zone).utc))}Z`;
          }
        }
        if (skips(rule, day))
          notes.push(
            `${e.title}: repeats skip ${rule.pattern === 'yearly' ? 'years' : 'months'} without that date.`,
          );
        const forever = rule.count === null && rule.until === null;
        const all = forever ? null : extent(rule, day, budget);
        if (skips(rule, day)) budget = all ? budget - all.n : 0;
        if (!all && !forever) notes.push(`${e.title}: too many repeats to count here.`);
        days = expand(rule, day, forever ? Math.min(room, 12) : room);
        if (!all) occurrences = null;
        else {
          if (occurrences !== null) occurrences += all.n;
          lastDay = Math.max(lastDay, all.last);
        }
        if (!all || all.n > days.length) cut = true;
      } else if (occurrences !== null) occurrences++;

      firstDay = Math.min(firstDay, day);
      lastDay = Math.max(lastDay, day);
      for (const d of days)
        for (let k = 0; k < span; k++)
          marks.push({
            at: (d + k) * DAY + (e.start - day * DAY),
            title: e.allDay ? e.title : `${writeTime(e.start)} ${e.title}`,
            kind: e.allDay ? 'All day' : rule ? 'Repeating' : 'Timed',
          });

      const base = digest(
        JSON.stringify([
          e.title,
          start,
          end,
          zone,
          e.location,
          e.description,
          rrule ?? '',
          ...(length ? [length] : []),
        ]),
      );
      const n = (used.get(base) ?? 0) + 1;
      used.set(base, n);
      const uid = `${stamp(start).slice(0, 8)}-${base}${n > 1 ? `-${n}` : ''}@formulast`;
      entries.push({
        title: e.title,
        start,
        end,
        location: e.location,
        description: e.description,
        rrule,
        zone: zone ?? undefined,
        uid,
        length,
      });
      listing.push({
        title: e.title,
        starts: when(e.start, e.allDay),
        ends: when(e.allDay ? e.end - DAY : e.end, e.allDay) + endTag,
        zone: e.allDay ? null : (zone ?? 'Floating'),
        repeats: rule ? ruleWords(rule, day) : null,
      });
      details.push({
        uid,
        title: e.title,
        allDay: e.allDay,
        start,
        end,
        length: elapsed,
        zone,
        rrule: rrule ?? null,
        location: e.location || null,
        description: e.description || null,
      });
    }
    if (cut) notes.push('The preview shows only the first occurrences of repeating events.');

    const file = writeCalendar(entries, tidy(clean(i.name)));
    check(
      file.length <= 50000,
      'The file would be too long. Shorten descriptions or split the events.',
      'events',
    );
    marks.sort((a, b) => a.at - b.at);
    return {
      eventCount: total,
      firstDate: fromDayNumber(firstDay),
      lastDate: occurrences === null ? null : fromDayNumber(lastDay),
      occurrences,
      notes,
      file,
      listing,
      details,
      preview: marks.map((m) => ({
        at: fromDayNumber(Math.floor(m.at / DAY)),
        title: m.title,
        kind: m.kind,
      })),
    };
  },
  checks: {
    'One VEVENT per event': (o) => o.file.split('\r\nBEGIN:VEVENT\r\n').length - 1 === o.eventCount,
    'UIDs are unique': (o) => new Set(o.details.map((d) => d.uid)).size === o.eventCount,
    'Lines end in CRLF': (o) => !/(^|[^\r])\n/.test(o.file) && o.file.endsWith('END:VCALENDAR\r\n'),
  },
  probes: [
    {
      events: Array.from({ length: 40 }, (_, k) => ({
        title: `Event ${k} ${'é'.repeat(60)}`,
        start: writeDateTime(dateTimeSeconds('2027-01-31T09:00') + k * 5 * DAY),
        description: 'Notes, with; commas '.repeat(15),
      })),
      allDay: [],
      zone: 'America/New_York',
      repeat: 'monthly',
      count: 1000,
      perEvent: [
        'Asia/Gaza',
        'Asia/Jerusalem',
        'America/Santiago',
        'Europe/London',
        'Australia/Sydney',
      ].map((zone, k) => ({
        event: `Event ${k} ${'é'.repeat(60)}`,
        zone,
      })),
    },
  ],
  examples: [
    {
      title: 'Conference trip',
      inputs: {
        name: 'Design week',
        zone: 'Europe/Lisbon',
        events: [
          {
            title: 'Flight to Lisbon',
            start: '2027-05-10T07:15',
            end: '2027-05-10T10:05',
            location: 'Heathrow, Terminal 5',
            description: 'Booking ref K7Q2LM; arrive two hours early.',
          },
          {
            title: 'Opening keynote',
            start: '2027-05-11T09:30',
            end: '2027-05-11T10:30',
            location: 'Main hall',
          },
          {
            title: 'Team dinner',
            start: '2027-05-12T19:30',
            end: '2027-05-12T21:30',
            location: 'Time Out Market',
            description: 'Table for eight, under Rivera.',
          },
        ],
        allDay: [
          {
            title: 'Design conference',
            start: '2027-05-11',
            end: '2027-05-13',
            location: 'Lisbon',
          },
        ],
      },
      outputs: {
        eventCount: 4,
        firstDate: '2027-05-10',
        lastDate: '2027-05-12',
        occurrences: 4,
        details: [{}, {}, {}, { start: '2027-05-11', end: '2027-05-14', allDay: true }],
      },
    },
    {
      title: 'Weekly class for a term',
      inputs: {
        zone: 'America/Chicago',
        events: [
          {
            title: 'Pottery class',
            start: '2027-09-14T18:00',
            end: '2027-09-14T20:00',
            location: 'Studio B',
          },
        ],
        repeat: 'weekly',
        ends: 'until',
        until: '2027-12-14',
      },
      // 23:59:59 CST on December 14 is 05:59:59 UTC the next day.
      outputs: {
        occurrences: 14,
        lastDate: '2027-12-14',
        details: [{ rrule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20271215T055959Z' }],
      },
    },
    {
      title: 'Mixed repeats without a time zone',
      inputs: {
        events: [
          { title: 'Book club', start: '2027-01-12T19:00' },
          { title: 'Standup', start: '2027-01-04T09:00', end: '2027-01-04T09:15' },
        ],
        allDay: [{ title: 'Rent due', start: '2027-01-01' }],
        perEvent: [
          { event: 'Book club', repeat: 'monthlyNth', count: 6 },
          { event: 'Standup', repeat: 'weekdays', until: '2027-01-15' },
          { event: 'Rent due', repeat: 'monthly', count: 12 },
        ],
      },
      outputs: {
        occurrences: 28,
        lastDate: '2027-12-01',
        details: [
          { rrule: 'FREQ=MONTHLY;BYDAY=2TU;COUNT=6', end: '2027-01-12T20:00' },
          { rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20270115T235959' },
          { rrule: 'FREQ=MONTHLY;COUNT=12' },
        ],
      },
    },
    {
      title: 'Every third day, five times',
      inputs: {
        allDay: [{ title: 'Water the seedlings', start: '2027-04-01' }],
        repeat: 'daily',
        every: 3,
        count: 5,
      },
      outputs: {
        occurrences: 5,
        lastDate: '2027-04-13',
        details: [{ rrule: 'FREQ=DAILY;INTERVAL=3;COUNT=5' }],
      },
    },
  ],
  refusals: [
    { inputs: {}, message: 'at least one event' },
    {
      inputs: { allDay: [{ title: 'Chores', start: '2027-01-02' }], repeat: 'weekdays' },
      message: 'weekend',
    },
  ],
});

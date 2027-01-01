import {
  check,
  DAY,
  dateTimeSeconds,
  defineFormula,
  f,
  fromDayNumber,
  HOUR,
  MINUTE,
  MONTHS,
  WEEKDAYS,
  writeDateTime,
  writeDuration,
  writeTime,
} from 'formulast';
import { type CalendarEvent, ics, time12, weekdayOf } from 'formulast/lib/clock';
import { abbrAt, offsetAt, offsetText, TZ_SOURCE, toUtc, zoneName } from 'formulast/lib/zones';
import { inYears, nameKey, tidy, whole } from '../_shared/w2-calendars-time';

const KINDS = { topic: 'Topic', break: 'Break' };
const m = (n: number) => n * MINUTE;

// biome-ignore lint/suspicious/noControlCharactersInRegex: iCalendar forbids these characters
const clean = (t: string | null) => tidy((t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' '));

function digest(t: string): string {
  let a = 0x811c9dc5;
  let b = 0x5bd1e995;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 13;
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** The kit's calendar writer with IDs drawn from the content. */
const calendar = (events: CalendarEvent[], name: string, utc: boolean) =>
  ics(events, { name, utc }).replace(/\r\nUID:([^-\r]*)-(\d+)@formulast\r\n/g, (_, at, n) => {
    const e = events[+n - 1];
    return `\r\nUID:${at}-${digest(JSON.stringify([e.title, e.start, e.end, e.location, e.description, utc]))}-${n}@formulast\r\n`;
  });

interface Block {
  topic: string;
  owner: string;
  rest: boolean;
  start: number;
  end: number;
}

export default defineFormula({
  title: 'Agenda builder',
  summary:
    'Turns a list of topics, lengths, and owners into a timed agenda you can share or import.',
  about:
    'List topics and breaks in order to get clock times for each, the finishing time, and the time each owner holds. Set a target end to see how far the agenda runs over or how much time is spare, and which items run late. Under More options you can add a changeover gap between topics, insert breaks automatically after a stretch of topics, and choose a time zone. An automatic break goes in before the topic that would pass the limit, never at the very end. Without a time zone the calendar file uses floating local times; with one, lengths are elapsed time across clock changes and the file stores them in UTC.',
  tags: [
    'meeting agenda',
    'run of show',
    'agenda template',
    'timed agenda',
    'workshop schedule',
    'when will my meeting end',
    'meeting planner',
    'schedule',
    'running order',
  ],
  sources: [
    {
      title: 'RFC 5545: Internet Calendaring and Scheduling Core Object Specification (iCalendar)',
      url: 'https://www.rfc-editor.org/rfc/rfc5545',
    },
    TZ_SOURCE,
  ],
  inputs: {
    start: f.datetime({ label: 'Starts' }),
    items: f.table({
      label: 'Agenda items',
      help: 'In running order. A break can go without a name.',
      min: 1,
      max: 60,
      columns: {
        topic: f.text({ label: 'Topic', maxLength: 100, default: '' }),
        length: f.duration({ label: 'Length', min: MINUTE, max: 12 * HOUR }),
        owner: f.optional(f.text({ label: 'Owner', maxLength: 40 })),
        kind: f.choice({ label: 'Type', options: KINDS, default: 'topic' }),
      },
    }),
    target: f.optional(f.datetime({ label: 'Target end' })),
    name: f.text({ label: 'Meeting title', maxLength: 80, default: 'Meeting agenda' }),
    location: f.optional(f.text({ label: 'Location', maxLength: 100, advanced: true })),
    zone: f.optional(f.zone({ label: 'Time zone', advanced: true })),
    gap: f.duration({
      label: 'Changeover between topics',
      help: 'Added between two topics in a row.',
      min: 0,
      max: HOUR,
      default: 0,
      advanced: true,
    }),
    autoBreaks: f.boolean({ label: 'Insert breaks automatically', default: false, advanced: true }),
    breakEvery: f.duration({
      label: 'Break after at most',
      min: 15 * MINUTE,
      max: 8 * HOUR,
      default: 90 * MINUTE,
      when: { autoBreaks: true },
      advanced: true,
    }),
    breakLength: f.duration({
      label: 'Automatic break length',
      min: MINUTE,
      max: 2 * HOUR,
      default: 10 * MINUTE,
      when: { autoBreaks: true },
      advanced: true,
    }),
    exportAs: f.choice({
      label: 'Calendar file holds',
      options: { one: 'One event with the agenda inside', each: 'One event per item' },
      default: 'one',
      advanced: true,
    }),
    clock: f.choice({
      label: 'Clock in text',
      options: { h24: '24-hour', h12: '12-hour' },
      default: 'h24',
      advanced: true,
    }),
  },
  outputs: {
    finish: f.datetime({ label: 'Finishes' }),
    status: f.optional(f.text({ label: 'Against the target' })),

    total: f.duration({ label: 'Total length' }),
    topicTime: f.duration({ label: 'Time on topics' }),
    breakTime: f.duration({ label: 'Time on breaks' }),
    gapTime: f.optional(f.duration({ label: 'Time on changeovers' })),
    schedule: f.table({
      label: 'Agenda',
      columns: {
        from: f.time({ label: 'From' }),
        to: f.time({ label: 'To' }),
        topic: f.text({ label: 'Topic' }),
        owner: f.optional(f.text({ label: 'Owner' })),
        length: f.duration({ label: 'Length' }),
        late: f.optional(f.text({ label: 'Target' })),
      },
    }),
    text: f.code({ label: 'Agenda to share', maxLength: 50000 }),
    owners: f.table({
      label: 'Time per owner',
      columns: {
        owner: f.text({ label: 'Owner' }),
        topics: f.integer({ label: 'Topics' }),
        time: f.duration({ label: 'Time' }),
        share: f.percent({ label: 'Share of topic time', decimals: 0 }),
      },
    }),
    file: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
    overrun: f.hidden(f.optional(f.duration({ label: 'Overrun' }))),
    spare: f.hidden(f.optional(f.duration({ label: 'Spare time' }))),
    blocks: f.hidden(
      f.table({
        label: 'Blocks',
        columns: {
          topic: f.text({ label: 'Topic' }),
          owner: f.optional(f.text({ label: 'Owner' })),
          kind: f.choice({ label: 'Type', options: KINDS }),
          shade: f.text({ label: 'Shown as' }),
          start: f.datetime({ label: 'Start' }),
          end: f.datetime({ label: 'End' }),
          length: f.duration({ label: 'Length' }),
          over: f.duration({ label: 'Past target' }),
        },
      }),
    ),
  },
  chart: {
    type: 'timeline',
    table: 'blocks',
    title: 'Timeline',
    label: 'topic',
    start: 'start',
    end: 'end',
    group: 'shade',
    lines: [{ x: 'target', label: 'Target' }],
  },
  compute: (i) => {
    inYears(i.start, 'start');
    const zone = i.zone ? zoneName(i.zone)! : null;
    const instant = (t: string, field: string) =>
      zone ? toUtc(t, zone, field).utc : dateTimeSeconds(t);
    const wall = (t: number) => (zone ? t + offsetAt(zone, t, 'start') : t);
    const t0 = instant(i.start, 'start');
    let goal: number | null = null;
    if (i.target !== null) {
      inYears(i.target, 'target');
      goal = instant(i.target, 'target');
      check(goal > t0, 'The target end must come after the start.', 'target');
      check(goal - t0 <= 7 * DAY, 'Set a target end within a week of the start.', 'target');
    }
    const gap = whole(i.gap);
    const limit = whole(i.breakEvery);

    const blocks: Block[] = [];
    let at = t0;
    let run = 0;
    let gaps = 0;
    const push = (topic: string, owner: string, rest: boolean, len: number) => {
      blocks.push({ topic, owner, rest, start: at, end: at + len });
      at += len;
    };
    i.items.forEach((it, r) => {
      const rest = it.kind === 'break';
      const topic = clean(it.topic) || (rest ? 'Break' : '');
      check(topic, `Row ${r + 1} needs a topic.`, 'items');
      const len = whole(it.length);
      const prev = blocks[blocks.length - 1];
      if (!rest && prev && !prev.rest) {
        if (i.autoBreaks && run + gap + len > limit) {
          push('Break', '', true, whole(i.breakLength));
          run = 0;
        } else {
          at += gap;
          gaps += gap;
          run += gap;
        }
      }
      push(topic, clean(it.owner), rest, len);
      run = rest ? 0 : run + len;
    });
    const end = at;
    check(end - t0 <= 7 * DAY, 'Keep the agenda within a week.', 'items');

    const size = (b: Block) => b.end - b.start;
    const topicTime = blocks.reduce((t, b) => t + (b.rest ? 0 : size(b)), 0);
    const breakTime = blocks.reduce((t, b) => t + (b.rest ? size(b) : 0), 0);
    const over = (b: Block) => (goal === null ? 0 : Math.max(0, b.end - Math.max(goal, b.start)));

    const show = i.clock === 'h12' ? time12 : writeTime;
    const range = (a: number, b: number) => `${show(wall(a))}–${show(wall(b))}`;
    const line = (b: Block) =>
      `${range(b.start, b.end)}  ${b.topic}${b.owner ? ` (${b.owner})` : ''} · ${writeDuration(size(b))}`;
    const w0 = wall(t0);
    const d0 = Math.floor(w0 / DAY);
    const date = fromDayNumber(d0);
    const title = clean(i.name) || 'Meeting agenda';
    const place = clean(i.location);
    let tag = '';
    if (zone) {
      const a = abbrAt(zone, t0);
      tag = ` ${/^[+-]/.test(a) ? offsetText(offsetAt(zone, t0)) : a}`;
    }
    const body = blocks.map(line).join('\n');
    const text = [
      title,
      `${WEEKDAYS[weekdayOf(d0)]}, ${MONTHS[+date.slice(5, 7) - 1]} ${+date.slice(8)}, ${date.slice(0, 4)} · ${range(t0, end)}${tag}`,
      ...(place ? [place] : []),
      '',
      body,
    ].join('\n');

    const diff = goal === null ? null : end - goal;
    const byOwner = new Map<string, { owner: string; topics: number; time: number }>();
    for (const b of blocks) {
      if (b.rest) continue;
      const k = b.owner ? `o${nameKey(b.owner)}` : '';
      const o = byOwner.get(k) ?? { owner: b.owner || 'No owner', topics: 0, time: 0 };
      o.topics++;
      o.time += size(b);
      byOwner.set(k, o);
    }
    const owners = [...byOwner.keys()].some(Boolean)
      ? [...byOwner.values()]
          .sort((a, b) => b.time - a.time)
          .map((o) => ({ ...o, share: (100 * o.time) / topicTime }))
      : [];

    const stampAt = (t: number) => writeDateTime(t);
    const events: CalendarEvent[] =
      i.exportAs === 'one'
        ? [{ title, start: stampAt(t0), end: stampAt(end), description: body, location: place }]
        : blocks.map((b) => ({
            title: b.topic,
            start: stampAt(b.start),
            end: stampAt(b.end),
            description: b.owner ? `${title}\nOwner: ${b.owner}` : title,
            location: place,
          }));

    return {
      finish: writeDateTime(wall(end)),
      status:
        diff === null
          ? null
          : diff > 0
            ? `Runs ${writeDuration(diff)} over${topicTime > diff ? `; trim topics by ${Math.ceil((100 * diff) / topicTime)}% to fit` : ''}`
            : diff < 0
              ? `Ends ${writeDuration(-diff)} early`
              : 'Ends right on time',
      overrun: diff === null ? null : Math.max(0, diff),
      spare: diff === null ? null : Math.max(0, -diff),
      total: end - t0,
      topicTime,
      breakTime,
      gapTime: gaps || null,
      schedule: blocks.map((b) => ({
        from: writeTime(wall(b.start)),
        to: writeTime(wall(b.end)),
        topic: b.topic,
        owner: b.owner || null,
        length: size(b),
        late: over(b)
          ? over(b) === size(b)
            ? 'After target'
            : `${writeDuration(over(b))} over`
          : null,
      })),
      text,
      owners,
      file: calendar(events, title, !!zone),
      blocks: blocks.map((b) => ({
        topic: b.topic,
        owner: b.owner || null,
        kind: b.rest ? ('break' as const) : ('topic' as const),
        shade: over(b) ? 'Runs over' : b.rest ? 'Break' : 'Topic',
        start: writeDateTime(wall(b.start)),
        end: writeDateTime(wall(b.end)),
        length: size(b),
        over: over(b),
      })),
    };
  },
  checks: {
    'Parts add up to the total': (o) =>
      o.topicTime + o.breakTime + (o.gapTime ?? 0) === o.total &&
      o.blocks.reduce((t, b) => t + b.length, 0) === o.topicTime + o.breakTime,
    'Time past the target matches the overrun': (o, i) =>
      o.overrun === null || !!i.gap || o.blocks.reduce((t, b) => t + b.over, 0) === o.overrun,
  },
  probes: [
    {
      items: Array.from({ length: 60 }, (_, k) => ({
        topic: `${k} ${'Planning, review; '.repeat(5)}`,
        length: 3600,
        owner: `Owner ${k}`,
      })),
      autoBreaks: true,
      breakEvery: 900,
      exportAs: 'each',
      zone: 'Europe/London',
      location: 'Hall',
    },
  ],
  examples: [
    {
      title: 'Quarterly planning workshop',
      inputs: {
        name: 'Q3 planning workshop',
        start: '2027-06-15T09:00',
        target: '2027-06-15T12:00',
        items: [
          { topic: 'Welcome and goals', length: m(10), owner: 'Dana' },
          { topic: 'Q2 results review', length: m(35), owner: 'Marcus' },
          { topic: 'Customer feedback themes', length: m(30), owner: 'Aiko' },
          { topic: 'Coffee', length: m(15), kind: 'break' },
          { topic: 'Prioritize Q3 bets', length: m(60), owner: 'Dana' },
          { topic: 'Risks and dependencies', length: m(25), owner: 'Marcus' },
          { topic: 'Owners and next steps', length: m(15), owner: 'Aiko' },
        ],
      },
      outputs: {
        finish: '2027-06-15T12:10',
        overrun: m(10),
        spare: 0,
        total: m(190),
        topicTime: m(175),
        breakTime: m(15),
        owners: [
          { owner: 'Dana', topics: 2, time: m(70), share: 40 },
          { owner: 'Marcus', topics: 2, time: m(60) },
          { owner: 'Aiko', topics: 2, time: m(45) },
        ],
      },
    },
    {
      title: 'Short weekly sync',
      inputs: {
        name: 'Weekly sync',
        start: '2027-02-08T14:00',
        items: [
          { topic: 'Wins', length: m(5), owner: 'Sam' },
          { topic: 'Blockers', length: m(15) },
          { topic: 'Next week', length: m(10), owner: 'Lee' },
        ],
      },
      outputs: {
        finish: '2027-02-08T14:30',
        overrun: null,
        text: 'Weekly sync\nMonday, February 8, 2027 · 14:00–14:30\n\n14:00–14:05  Wins (Sam) · 5 min\n14:05–14:20  Blockers · 15 min\n14:20–14:30  Next week (Lee) · 10 min',
      },
    },
    {
      title: 'Training day with automatic breaks',
      inputs: {
        name: 'Onboarding',
        start: '2027-09-01T09:00',
        target: '2027-09-01T13:00',
        autoBreaks: true,
        breakEvery: m(60),
        breakLength: m(10),
        gap: m(5),
        exportAs: 'each',
        zone: 'Europe/Berlin',
        items: [
          { topic: 'Company tour', length: m(30) },
          { topic: 'Tools setup', length: m(25) },
          { topic: 'Security basics', length: m(45) },
          { topic: 'Meet the team', length: m(40) },
        ],
      },
      // 30 + 5 + 25 = 60, break 10, 45, break 10, 40.
      outputs: { finish: '2027-09-01T11:45', breakTime: m(20), gapTime: m(5), spare: m(75) },
    },
  ],
  refusals: [
    {
      inputs: {
        start: '2027-02-08T14:00',
        target: '2027-02-08T13:00',
        items: [{ topic: 'A', length: 600 }],
      },
      message: 'after the start',
    },
  ],
});

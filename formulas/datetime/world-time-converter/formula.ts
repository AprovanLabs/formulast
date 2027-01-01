import {
  DAY,
  dateTimeSeconds,
  defineFormula,
  f,
  HOUR,
  WEEKDAYS,
  writeDateTime,
  writeDuration,
  writeTime,
} from 'formulast';
import { time12, weekdayOf } from 'formulast/lib/clock';
import {
  abbrAt,
  isSummerTime,
  offsetAt,
  offsetText,
  TZ_SOURCE,
  TZ_VERSION,
  zoneName,
  zoneNames,
} from 'formulast/lib/zones';
import {
  changesBetween,
  changeText,
  cityOf,
  clockOf,
  dayLabel,
  dayOf,
  resolveLocal,
  tidy,
  zoneTag,
} from '../_shared/w2-calendars-zones';

const MOST = 60;
const GRID = 8;
const SOON = 14 * DAY;

const shiftText = (d: number) =>
  d === 0
    ? 'Same day'
    : d === 1
      ? 'Next day'
      : d === -1
        ? 'Previous day'
        : d > 0
          ? `${d} days later`
          : `${-d} days earlier`;

const diffText = (s: number) => {
  if (s === 0) return 'Same time';
  const m = Math.abs(s) / 60;
  const span = [m >= 60 && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean);
  return `${span.join(' ')} ${s > 0 ? 'ahead' : 'behind'}`;
};

const brief = (s: number) => {
  if (!s) return '0';
  const m = Math.abs(s) / 60;
  return `${s > 0 ? '+' : '−'}${Math.floor(m / 60)}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} h`;
};

const iso = (utc: number, off: number) => {
  const t = writeDateTime(utc + off);
  const full = t.length === 16 ? `${t}:00` : t;
  return full + (off ? offsetText(off).slice(3) : 'Z');
};

export default defineFormula({
  title: 'World time converter',
  summary:
    'Converts a date and time into many named time zones at once, with daylight saving applied.',
  about: `Enter a time in one place to see it in up to ${MOST} others, each with its UTC offset, abbreviation, and change of date. Daylight saving follows the rules in force on that date (IANA ${TZ_VERSION}, for 2025 to 2035), so gaps between countries that switch on different weekends come out right. A time skipped when clocks go forward moves forward by the length of the jump. A time repeated when clocks go back means the first occurrence unless you choose the second. Day changes compare with the date in the source zone. Where a zone has no standard abbreviation, the database uses a number such as +04. Governments change these rules, so check dates far ahead.`,
  tags: [
    'time zone converter',
    'world clock',
    'daylight saving time',
    'what time is it in',
    'convert time zones',
    'timezone',
    'utc offset',
    'time difference',
    'dst',
  ],
  equation: 'target time = source time − source offset + target offset',
  sources: [TZ_SOURCE],
  inputs: {
    at: f.datetime({ label: 'Date and time' }),
    from: f.zone({ label: 'In time zone' }),
    to: f.table({
      label: 'Convert to',
      help: 'The first row gives the headline. A label such as a city or a name is optional.',
      min: 1,
      max: MOST,
      columns: {
        zone: f.zone({ label: 'Time zone' }),
        label: f.optional(f.text({ label: 'Label', maxLength: 40 })),
      },
    }),
    order: f.choice({
      label: 'Order',
      options: { given: 'As entered', east: 'West to east', west: 'East to west' },
      default: 'given',
      advanced: true,
    }),
    clock: f.choice({
      label: 'Clock in text',
      options: { h24: '24-hour', h12: '12-hour' },
      default: 'h24',
      advanced: true,
    }),
    repeated: f.choice({
      label: 'If the time happens twice',
      help: 'Applies only when clocks go back and repeat the hour.',
      options: { first: 'First occurrence', second: 'Second occurrence' },
      default: 'first',
      advanced: true,
    }),
  },
  outputs: {
    converted: f.datetime({ label: 'Converted time' }),
    warning: f.optional(f.text({ label: 'Clock change' })),
    where: f.text({ label: 'Place' }),
    dayShift: f.text({ label: 'Day change' }),
    difference: f.text({ label: 'Difference' }),
    source: f.text({ label: 'Source time' }),
    utc: f.text({ label: 'UTC' }),
    notes: f.list({ label: 'Clock change notes', of: f.text({ label: 'Note' }) }),
    times: f.table({
      label: 'Times around the world',
      columns: {
        place: f.text({ label: 'Place' }),
        time: f.time({ label: 'Time' }),
        day: f.text({ label: 'Day' }),
        shift: f.text({ label: 'Day change' }),
        abbr: f.text({ label: 'Zone' }),
        offset: f.text({ label: 'Offset' }),
        difference: f.text({ label: 'Ahead' }),
      },
    }),
    share: f.code({ label: 'Text to share', maxLength: 20000 }),
    hourly: f.grid({
      label: 'Hour by hour',
      help: `The source day hour by hour, for up to ${GRID} places. +1 and −1 mark another date.`,
      labels: true,
    }),
    upcoming: f.table({
      label: 'Next clock change',
      columns: {
        place: f.text({ label: 'Place' }),
        date: f.date({ label: 'Date' }),
        change: f.text({ label: 'Change' }),
        offset: f.text({ label: 'New offset' }),
      },
    }),
    adjustment: f.hidden(
      f.choice({
        label: 'Source time check',
        options: {
          exact: 'Exists once',
          gap: 'Skipped by a clock change',
          overlap: 'Happens twice',
        },
      }),
    ),
    unix: f.hidden(f.integer({ label: 'Unix time', grouping: false })),
    details: f.hidden(
      f.table({
        label: 'Details',
        columns: {
          place: f.text({ label: 'Place' }),
          zone: f.zone({ label: 'Time zone' }),
          local: f.datetime({ label: 'Local time' }),
          iso: f.text({ label: 'ISO 8601' }),
          weekday: f.text({ label: 'Weekday' }),
          abbr: f.text({ label: 'Abbreviation' }),
          offsetSeconds: f.integer({ label: 'UTC offset in seconds' }),
          hoursAhead: f.number({ label: 'Hours ahead', unit: 'h' }),
          dayShift: f.integer({ label: 'Day shift' }),
          summerTime: f.boolean({ label: 'Daylight saving time' }),
        },
      }),
    ),
  },
  compute: ({ at, from, to, order, clock, repeated }) => {
    const src = zoneName(from)!;
    const { utc, kind, note } = resolveLocal(at, src, repeated === 'second', 'at');
    const show = clock === 'h12' ? time12 : writeTime;
    const base = offsetAt(src, utc);
    const here = utc + base;
    const today = dayOf(here);
    const say = (t: number, z: string) => `${dayLabel(dayOf(t))}, ${show(t)} ${zoneTag(z, utc)}`;

    const seen = new Set<string>();
    const rows = to.map((r, k) => {
      const zone = zoneName(r.zone)!;
      const named = tidy(r.label) || cityOf(zone);
      let place = named;
      for (let n = 2; seen.has(place.toLowerCase()); n++) place = `${named} (${n})`;
      seen.add(place.toLowerCase());
      const off = offsetAt(zone, utc, 'to');
      const t = utc + off;
      return { k, zone, place, off, t, shift: dayOf(t) - today, diff: off - base };
    });
    const lead = rows[0];
    const sorted = rows.slice();
    if (order === 'east') sorted.sort((a, b) => a.off - b.off || a.k - b.k);
    if (order === 'west') sorted.sort((a, b) => b.off - a.off || a.k - b.k);

    const notes: string[] = note ? [note] : [];
    const upcoming: { place: string; date: string; change: string; offset: string }[] = [];
    const cache = new Map<string, ReturnType<typeof changesBetween>>();
    const changes = (z: string) => {
      let c = cache.get(z);
      if (!c) {
        c = changesBetween(z, utc - DAY, utc + 400 * DAY);
        cache.set(z, c);
      }
      return c;
    };
    const watched = [{ zone: src, place: cityOf(src), t: here }, ...sorted];
    const told = new Set<string>();
    for (const w of watched) {
      const list = changes(w.zone);
      const next = list.find((c) => c.utc > utc);
      if (next)
        upcoming.push({
          place: w.place,
          date: writeDateTime(next.utc + next.before).slice(0, 10),
          change: `${next.after > next.before ? 'Forward' : 'Back'} ${writeDuration(Math.abs(next.after - next.before))} at ${show(next.utc + next.before)}`,
          offset: offsetText(next.after),
        });
      if (told.has(w.zone)) continue;
      told.add(w.zone);
      for (const c of list) {
        if (w.zone === src && kind !== 'exact' && Math.abs(c.utc - utc) <= 3 * HOUR) continue;
        const sameDay = dayOf(c.utc + c.before) === dayOf(w.t);
        if (sameDay || (c.utc > utc && c.utc - utc <= SOON))
          notes.push(`${w.place}: ${changeText(c)}${c.utc <= utc ? ' (already applied)' : ''}.`);
      }
    }

    // The source day, one real hour at a time.
    const dayClock = clockOf(src, (today - 1) * DAY - base, (today + 2) * DAY - base);
    const first = dayClock.utc(today * DAY);
    const last = dayClock.utc((today + 1) * DAY);
    const cols = sorted.slice(0, GRID).map((r) => ({
      place: r.place,
      c: clockOf(r.zone, first - DAY, last + DAY),
    }));
    const labels: string[] = [];
    const grid: string[][] = [];
    for (let u = first; u < last; u += HOUR) {
      labels.push(show(dayClock.local(u)));
      grid.push(
        cols.map(({ c }) => {
          const t = c.local(u);
          const d = dayOf(t) - today;
          return `${show(t)}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}`;
        }),
      );
    }

    return {
      converted: writeDateTime(lead.t),
      where:
        lead.place === zoneTag(lead.zone, utc)
          ? lead.place
          : `${lead.place} (${zoneTag(lead.zone, utc)})`,
      dayShift: shiftText(lead.shift),
      difference: diffText(lead.diff),
      source: `${cityOf(src)}: ${say(here, src)}`,
      utc: iso(utc, 0),
      adjustment: kind,
      warning:
        kind === 'gap'
          ? 'That time is skipped; moved forward'
          : kind === 'overlap'
            ? `That time happens twice; using the ${repeated} one`
            : null,
      notes,
      times: sorted.map((r) => {
        const t = writeDateTime(r.t);
        return {
          place: r.place,
          time: t.slice(11),
          day: dayLabel(dayOf(r.t)),
          shift: shiftText(r.shift),
          abbr: abbrAt(r.zone, utc),
          offset: offsetText(r.off),
          difference: brief(r.diff),
        };
      }),
      share: [
        `${cityOf(src)}: ${say(here, src)}`,
        ...sorted
          .filter((r) => r.zone !== src || r.place !== cityOf(src))
          .map((r) => `${r.place}: ${say(r.t, r.zone)}`),
      ].join('\n'),
      hourly: { columns: cols.map((c) => c.place), labels, rows: grid },
      upcoming,
      unix: utc,
      details: sorted.map((r) => ({
        place: r.place,
        zone: r.zone,
        local: writeDateTime(r.t),
        iso: iso(utc, r.off),
        weekday: WEEKDAYS[weekdayOf(dayOf(r.t))],
        abbr: abbrAt(r.zone, utc),
        offsetSeconds: r.off,
        hoursAhead: r.diff / HOUR,
        dayShift: r.shift,
        summerTime: isSummerTime(r.zone, utc),
      })),
    };
  },
  checks: {
    'Every row names the same instant': (o) =>
      o.details.every((d) => dateTimeSeconds(d.local) - d.offsetSeconds === o.unix),
    'One row per place': (o, i) => o.times.length === i.to.length,
  },
  probes: [
    {
      to: zoneNames()
        .filter((_, k) => k % 7 === 0)
        .slice(0, MOST)
        .map((zone) => ({ zone, label: `${zone}`.padEnd(40, 'x') })),
    },
    { at: '2025-01-01T00:00', from: 'Pacific/Kiritimati', to: [{ zone: 'Pacific/Pago_Pago' }] },
    { at: '2035-12-31T23:59', from: 'Pacific/Pago_Pago', to: [{ zone: 'Pacific/Kiritimati' }] },
  ],
  examples: [
    {
      title: 'Launch call during the March gap',
      inputs: {
        at: '2027-03-17T09:00',
        from: 'America/New_York',
        to: [
          { zone: 'Europe/London' },
          { zone: 'Europe/Berlin' },
          { zone: 'Asia/Kolkata', label: 'Bengaluru' },
          { zone: 'Asia/Tokyo' },
          { zone: 'America/Los_Angeles', label: 'San Francisco' },
          { zone: 'Australia/Sydney' },
        ],
      },
      outputs: {
        converted: '2027-03-17T13:00',
        utc: '2027-03-17T13:00:00Z',
        adjustment: 'exact',
        times: [
          { place: 'London', time: '13:00', abbr: 'GMT', offset: 'UTC' },
          { place: 'Berlin', time: '14:00', abbr: 'CET', offset: 'UTC+01:00' },
          { place: 'Bengaluru', time: '18:30', abbr: 'IST', difference: '+9:30 h' },
          { place: 'Tokyo', time: '22:00', abbr: 'JST' },
          { place: 'San Francisco', time: '06:00', abbr: 'PDT', difference: '−3 h' },
          {
            place: 'Sydney',
            time: '00:00',
            day: 'Thu Mar 18',
            abbr: 'AEDT',
            shift: 'Next day',
          },
        ],
      },
    },
    {
      title: 'Skipped hour in Chicago',
      inputs: {
        at: '2027-03-14T02:30',
        from: 'America/Chicago',
        to: [{ zone: 'Europe/London' }, { zone: 'Asia/Tokyo' }],
      },
      outputs: {
        converted: '2027-03-14T08:30',
        adjustment: 'gap',
        source: 'Chicago: Sun Mar 14, 03:30 CDT',
        times: [{ time: '08:30' }, { time: '17:30', abbr: 'JST' }],
      },
    },
    {
      title: 'Second pass through a repeated hour',
      inputs: {
        at: '2027-11-07T01:30',
        from: 'America/Los_Angeles',
        to: [{ zone: 'UTC' }, { zone: 'Asia/Kathmandu' }],
        repeated: 'second',
      },
      outputs: {
        converted: '2027-11-07T09:30',
        adjustment: 'overlap',
        details: [
          { iso: '2027-11-07T09:30:00Z', hoursAhead: 8 },
          { iso: '2027-11-07T15:15:00+05:45', hoursAhead: 13.75 },
        ],
      },
    },
    {
      title: 'Two days apart across the date line',
      inputs: {
        at: '2027-06-10T23:30',
        from: 'Pacific/Pago_Pago',
        to: [{ zone: 'Pacific/Kiritimati' }, { zone: 'Pacific/Auckland' }],
        clock: 'h12',
      },
      outputs: {
        converted: '2027-06-12T00:30',
        dayShift: '2 days later',
        share:
          'Pago Pago: Thu Jun 10, 11:30 PM SST\nKiritimati: Sat Jun 12, 12:30 AM UTC+14:00\nAuckland: Fri Jun 11, 10:30 PM NZST',
      },
    },
    {
      title: 'Half-hour jump on Lord Howe Island',
      inputs: {
        at: '2027-10-03T02:15',
        from: 'Australia/Lord_Howe',
        to: [{ zone: 'Australia/Sydney' }, { zone: 'America/Sao_Paulo', label: 'São Paulo' }],
        order: 'east',
      },
      outputs: {
        converted: '2027-10-03T01:45',
        adjustment: 'gap',
        times: [
          { place: 'São Paulo', time: '12:45', shift: 'Previous day' },
          { place: 'Sydney', time: '01:45', abbr: 'AEST' },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: { at: '2040-01-01T12:00', from: 'UTC', to: [{ zone: 'Asia/Tokyo' }] },
      message: '2025 to 2035',
    },
  ],
});

import {
  check,
  DAY,
  dayNumber,
  defineFormula,
  f,
  refuse,
  WEEKDAYS,
  writeDateTime,
} from 'formulast';
import { ics } from 'formulast/lib/clock';
import { TZ_SOURCE, TZ_YEARS, toUtc, zoneName } from 'formulast/lib/zones';
import { clip, dow, iso, LAST, ymd } from '../_shared/w1-cal';
import { describe, expand, parseRule, readWhen, showWhen, type When } from './rrule';

const MAX = 500;

interface Prop {
  name: string;
  zone: string | null;
  value: string;
}

function readProp(line: string): Prop {
  const c = line.indexOf(':');
  const [name, ...params] = line.slice(0, c).split(';');
  let zone: string | null = null;
  for (const p of params) {
    const [k, v = ''] = p.split('=');
    const key = k.toUpperCase();
    if (key === 'TZID' && v) zone = v.replace(/"/g, '').slice(0, 60);
    else if (!(key === 'VALUE' && /^DATE(-TIME)?$/i.test(v)))
      refuse(`The parameter "${clip(p, 30)}" is not supported.`, 'rule');
  }
  return { name: name.toUpperCase(), zone, value: line.slice(c + 1).trim() };
}

const at = (w: When) => w.day * DAY + (w.sec ?? 0);

export default defineFormula({
  title: 'Recurrence rule expansion',
  summary: 'Lists the dates an iCalendar RRULE produces and explains the rule in plain English.',
  about:
    'Expands RFC 5545 rules with FREQ of DAILY, WEEKLY, MONTHLY, or YEARLY and INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYYEARDAY, BYMONTH, BYSETPOS, and WKST. Other parts, sub-daily frequencies, RDATE, and EXRULE are refused. Dates that do not exist, such as February 30, are skipped. If the start does not match the rule, it is left out and a note says so. UNTIL is inclusive; a date-only UNTIL covers that whole day. Exclusions apply after COUNT, and a date-only exclusion removes that day. Times keep the same clock time. With a TZID start, a UTC UNTIL or exclusion is converted using zone rules for 2025 to 2035. In other years, or when the zone is not known here, such an UNTIL is accepted only if no offset could change the result. Up to 500 occurrences per run; very sparse rules stop early with a notice.',
  tags: [
    'dates',
    'rrule',
    'icalendar',
    'ics',
    'rfc 5545',
    'recurring events',
    'repeat schedule',
    'what does this rrule mean',
  ],
  sources: [
    {
      title:
        'RFC 5545, Internet Calendaring and Scheduling Core Object Specification, section 3.3.10',
      url: 'https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10',
    },
    TZ_SOURCE,
  ],
  inputs: {
    rule: f.code({
      label: 'Rule',
      maxLength: 3000,
      help: 'FREQ=MONTHLY;BYDAY=-1FR;COUNT=6. DTSTART and EXDATE lines may be pasted along with it.',
    }),
    start: f.optional(
      f.text({
        label: 'Start',
        maxLength: 40,
        help: 'A date such as 2027-03-01 or a date-time such as 2027-03-01T09:00. Leave empty when the rule has a DTSTART line.',
      }),
    ),
    exclude: f.text({
      label: 'Excluded dates',
      maxLength: 3000,
      multiline: true,
      default: '',
      help: 'Dates or date-times to leave out, separated by commas or new lines.',
    }),
    limit: f.integer({ label: 'Most occurrences to list', min: 1, max: MAX, default: 50 }),
    from: f.optional(
      f.date({
        label: 'List from',
        advanced: true,
        help: 'Earlier occurrences still count toward COUNT.',
      }),
    ),
  },
  outputs: {
    description: f.text({ label: 'Meaning' }),
    total: f.integer({ label: 'Occurrences listed' }),
    first: f.optional(f.text({ label: 'First' })),
    last: f.optional(f.text({ label: 'Last' })),
    ending: f.text({ label: 'Series' }),
    notes: f.optional(f.text({ label: 'Notes', multiline: true })),
    occurrences: f.table({
      label: 'Occurrences',
      max: MAX,
      columns: {
        n: f.integer({ label: '#' }),
        date: f.date({ label: 'Date' }),
        weekday: f.text({ label: 'Weekday' }),
        time: f.optional(f.time({ label: 'Time' })),
      },
    }),
    list: f.code({ label: 'Occurrences as text', maxLength: 20000 }),
    calendar: f.code({ label: 'Calendar file', syntax: 'ics', maxLength: 50000 }),
  },
  chart: { type: 'calendar', table: 'occurrences', date: 'date', title: 'Occurrences' },
  compute: ({ rule, start, exclude, limit, from }) => {
    const lines = rule
      .replace(/\r?\n[ \t]/g, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let body: string | null = null;
    let begin: When | null = start?.trim() ? readWhen(start, 'start') : null;
    const ex: When[] = [];
    for (const line of lines) {
      if (!/^[A-Za-z-]+[;:]/.test(line) || !line.includes(':')) {
        check(body === null, 'Give one rule only.', 'rule');
        body = line;
        continue;
      }
      const p = readProp(line);
      if (p.name === 'RRULE') {
        check(body === null, 'Give one rule only.', 'rule');
        check(!p.zone, 'RRULE takes no TZID.', 'rule');
        body = p.value;
      } else if (p.name === 'DTSTART') {
        check(
          !begin,
          'Give the start once, either in the Start field or as a DTSTART line.',
          'start',
        );
        begin = readWhen(p.value, 'rule', p.zone);
      } else if (p.name === 'EXDATE') {
        for (const v of p.value.split(',')) ex.push(readWhen(v, 'rule', p.zone));
      } else
        refuse(
          `${clip(p.name, 20)} is not supported. Use DTSTART, RRULE, and EXDATE lines.`,
          'rule',
        );
    }
    check(body, 'Enter a rule such as FREQ=WEEKLY;COUNT=10.', 'rule');
    check(begin, 'Enter a start date.', 'start');
    const s: When = begin;
    const r = parseRule(body);
    for (const v of exclude.split(/[,;\n]+/)) if (v.trim()) ex.push(readWhen(v, 'exclude'));

    const zone = s.zone ? zoneName(s.zone) : null;
    const lo = ymd(TZ_YEARS[0], 1, 1) * DAY;
    const hi = ymd(TZ_YEARS[1] + 1, 1, 1) * DAY;
    const instant = (local: number) =>
      zone && local >= lo && local < hi ? toUtc(writeDateTime(local), zone, 'rule').utc : null;

    const unknown = `The time zone "${s.zone}" isn't known here`;
    const years = `${TZ_YEARS[0]} to ${TZ_YEARS[1]}`;

    let past: ((d: number) => boolean) | null = null;
    const u = r.until;
    if (u) {
      if (u.sec === null || s.sec === null) past = (d) => d > u.day;
      else if (s.zone && u.utc) {
        const limitAt = at(u);
        past = (d) => {
          const local = d * DAY + s.sec!;
          const t = instant(local);
          if (t !== null) return t > limitAt;
          if (local + 12 * 3600 <= limitAt) return false;
          if (local - 14 * 3600 > limitAt) return true;
          return refuse(
            zone
              ? `Whether ${iso(d)} falls before the UTC UNTIL depends on the offset of ${s.zone}, which is known here only for ${years}. Write UNTIL in local time.`
              : `${unknown}, so this can't tell whether ${iso(d)} falls before the UTC UNTIL. Write UNTIL in local time or use an IANA zone such as America/New_York.`,
            'rule',
          );
        };
      } else {
        check(
          u.utc === s.utc,
          'UNTIL and the start must both be in UTC (Z) or both in local time.',
          'rule',
        );
        past = (d) => d * DAY + s.sec! > at(u);
      }
    }

    const skip = new Set<number>();
    for (const e of ex) {
      if (e.sec === null) {
        skip.add(e.day);
        continue;
      }
      check(s.sec !== null, 'Exclude whole dates when the start has no time.', 'exclude');
      if (e.zone && e.zone !== s.zone)
        refuse('Exclusions must use the same TZID as the start.', 'rule');
      if (s.zone && e.utc) {
        check(
          zone,
          `${unknown}, so UTC exclusions can't be converted. Write them in local time or use an IANA zone such as America/New_York.`,
          'exclude',
        );
        let hit = false;
        for (let d = e.day - 1; d <= e.day + 1; d++) {
          const local = d * DAY + s.sec;
          const t = instant(local);
          check(
            t !== null,
            `UTC exclusions for ${s.zone} work only in ${years}. Write them in local time.`,
            'exclude',
          );
          if (t === at(e)) {
            skip.add(d);
            hit = true;
          }
        }
        if (!hit) skip.add(1e9 + skip.size);
        continue;
      }
      check(
        e.utc === s.utc,
        'Exclusions and the start must both be in UTC (Z) or both in local time.',
        'exclude',
      );
      skip.add(e.sec === s.sec ? e.day : 1e9 + skip.size);
    }

    const fromDay = from ? dayNumber(from) : s.day;
    const x = expand(r, s.day, {
      limit,
      from: fromDay,
      skip,
      past,
      untilDay: u ? u.day : LAST,
    });
    const notes: string[] = [];
    if (!x.synced && x.stop !== 'never')
      notes.push(`The start ${showWhen(s.day, s)} does not match the rule, so it is not included.`);
    if (x.excluded.length) notes.push(`${x.excluded.length} excluded.`);
    const unused = skip.size - x.excluded.length;
    if (unused > 0 && x.stop !== 'limit' && fromDay <= s.day)
      notes.push(
        `${unused} ${unused === 1 ? 'exclusion matches' : 'exclusions match'} no occurrence.`,
      );
    const time = s.sec === null ? null : showWhen(s.day, s).slice(11, 19);
    const shown = x.days.map((d) => showWhen(d, s));
    const description = describe(r, s);
    const events = x.days.slice(0, 200).map((d) => {
      const begin = time ? `${iso(d)}T${time}` : iso(d);
      return d === LAST
        ? { title: 'Occurrence', start: begin, end: begin }
        : { title: 'Occurrence', start: begin };
    });
    if (x.days.length > 200) notes.push('The calendar file holds the first 200 occurrences.');
    return {
      description,
      total: x.days.length,
      first: shown[0] ?? null,
      last: shown[shown.length - 1] ?? null,
      ending: {
        count: 'Ended after COUNT occurrences',
        until: 'Ended at UNTIL',
        limit: `More follow after these ${limit}`,
        budget: x.days.length
          ? 'Stopped early at the work limit; more may follow'
          : `No dates match before ${iso(x.searched ?? s.day)}, where the search stopped`,
        never: x.days.length ? 'No further dates match' : 'No dates match this rule',
      }[x.stop],
      notes: notes.length ? notes.join(' ') : null,
      occurrences: x.days.map((d, i) => ({
        n: i + 1,
        date: iso(d),
        weekday: WEEKDAYS[dow(d)],
        time,
      })),
      list: shown.join('\n'),
      calendar: events.length
        ? ics(events, { name: 'Occurrences', utc: s.utc, zone: s.zone ?? undefined })
        : '',
    };
  },
  checks: {
    'Occurrences ascend': (o) =>
      o.occurrences.every((v, i) => !i || v.date > o.occurrences[i - 1].date),
  },
  probes: [
    { rule: 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30', start: '0001-01-01' },
    { rule: 'FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30;INTERVAL=7', start: '0001-01-01' },
    { rule: 'FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30', start: '0001-01-01' },
    { rule: 'FREQ=WEEKLY;BYMONTH=2;BYDAY=MO;BYSETPOS=3', start: '0001-01-01' },
    { rule: 'FREQ=YEARLY;BYDAY=MO,TU,WE;BYSETPOS=-1', start: '2000-01-01', limit: 500 },
    { rule: 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29;BYDAY=FR', start: '2000-01-01', limit: 500 },
    { rule: 'FREQ=DAILY;COUNT=100000', start: '1900-01-01', from: '2100-01-01' },
    { rule: 'FREQ=DAILY', start: '2027-01-01T09:00', limit: 500 },
    { rule: 'FREQ=DAILY', start: '9999-12-01' },
  ],
  examples: [
    {
      title: 'Last weekday of each month',
      inputs: {
        rule: 'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1;COUNT=6',
        start: '2027-01-29',
      },
      outputs: {
        total: 6,
        list: '2027-01-29\n2027-02-26\n2027-03-31\n2027-04-30\n2027-05-31\n2027-06-30',
      },
    },
    {
      title: 'Every other Tuesday and Thursday',
      inputs: {
        rule: 'DTSTART;TZID=America/New_York:19970902T090000\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=8;WKST=SU;BYDAY=TU,TH',
      },
      outputs: {
        total: 8,
        first: '1997-09-02T09:00:00',
        last: '1997-10-16T09:00:00',
        occurrences: ['09-02', '09-04', '09-16', '09-18', '09-30', '10-02', '10-14', '10-16'].map(
          (d) => ({
            date: `1997-${d}`,
          }),
        ),
      },
    },
    {
      title: 'US election day',
      inputs: {
        rule: 'FREQ=YEARLY;INTERVAL=4;BYMONTH=11;BYDAY=TU;BYMONTHDAY=2,3,4,5,6,7,8',
        start: '1996-11-05',
        limit: 3,
      },
      outputs: { list: '1996-11-05\n2000-11-07\n2004-11-02' },
    },
    {
      title: 'Friday the 13th with an exclusion',
      inputs: {
        rule: 'FREQ=MONTHLY;BYDAY=FR;BYMONTHDAY=13',
        start: '1997-09-02',
        exclude: '1997-09-02',
        limit: 5,
      },
      outputs: { list: '1998-02-13\n1998-03-13\n1998-11-13\n1999-08-13\n2000-10-13' },
    },
    {
      title: 'Days of the year every third year',
      inputs: {
        rule: 'FREQ=YEARLY;INTERVAL=3;COUNT=5;BYYEARDAY=1,100,200',
        start: '1997-01-01T09:00Z',
      },
      outputs: {
        occurrences: ['1997-01-01', '1997-04-10', '1997-07-19', '2000-01-01', '2000-04-09'].map(
          (date) => ({ date }),
        ),
      },
    },
    {
      title: 'Weekly until a date, minus a holiday',
      inputs: {
        rule: 'FREQ=WEEKLY;UNTIL=20271231T235959Z',
        start: '2027-12-04T10:00Z',
        exclude: '2027-12-25T10:00Z',
      },
      outputs: { total: 3, last: '2027-12-18T10:00:00Z' },
    },
  ],
  refusals: [
    {
      inputs: { rule: 'FREQ=HOURLY;INTERVAL=3', start: '2027-01-01T09:00' },
      message: 'not supported',
    },
    {
      inputs: { rule: 'FREQ=WEEKLY;BYMONTHDAY=3', start: '2027-01-01' },
      message: 'does not allow',
    },
  ],
});

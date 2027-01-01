import { check, dayNumber, defineFormula, f, WEEKDAYS } from 'formulast';
import { clip, dow, inRange, type Stamp, shiftStamp, writeStamp } from '../_shared/w1-cal';
import { type Parsed, parseLine, weekdayClash } from './parse';

const MAX_LINES = 400;
const OUT = 'Outside the supported years 1 to 9999.';
const NAMES = { dmy: 'day/month/year', mdy: 'month/day/year' };

function render(p: Parsed, day: number, utc: boolean): string | null {
  let s: Stamp = { day: day + p.time.carry, sec: p.time.sec, frac: p.time.frac, off: p.time.off };
  if (utc && s.off !== null) s = { ...shiftStamp(s, -s.off * 60), off: 0 };
  return inRange(s.day) ? writeStamp(s) : null;
}

/** Drops readings that a written weekday rules out, or returns why none is left. */
function settle(p: Parsed | string, utc: boolean): Parsed | string {
  if (typeof p === 'string' || p.day !== null) return p;
  let { dmy, mdy } = p;
  const clash = weekdayClash(p, (dmy ?? mdy)!);
  if (dmy !== null && mdy !== null && dmy !== mdy) {
    const a = !weekdayClash(p, dmy);
    const b = !weekdayClash(p, mdy);
    if (a && b) return p;
    if (!a && !b) return 'Neither reading of that date falls on the written weekday.';
    if (a) mdy = null;
    else dmy = null;
  } else if (clash) return clash;
  if (render(p, (dmy ?? mdy)!, utc) === null) return OUT;
  return { ...p, dmy, mdy };
}

export default defineFormula({
  title: 'Date parser',
  summary: 'Converts a list of dates in mixed formats to ISO 8601 and flags ambiguous ones.',
  about:
    'Paste one date per line, up to 400. Reads ISO 8601 calendar, week, and ordinal dates, compact YYYYMMDD and YYYYMMDDhhmmss, numeric dates with / - or . separators, English month names, RFC 2822 with comments, and JavaScript date strings, with optional times and offsets. A numeric date valid in both orders is flagged and the other reading is shown. A written weekday must match. If only one order fits, that one is used. Inference takes the order from such lines and falls back to your preference when they are missing or disagree. Zones: Z, UTC, GMT, UT, numeric offsets, and the RFC 2822 US zones (CST is −06:00). Other abbreviations, dates without a year, Unix timestamps, leap seconds, and fractions above seconds are reported as errors. An ISO week without a weekday means Monday, and 24:00 means the next midnight. Results stay in years 1 to 9999.',
  tags: [
    'dates',
    'date format converter',
    'parse date',
    'convert to iso 8601',
    'dd/mm or mm/dd',
    'rfc 2822',
    'normalize dates',
    'iso week date',
  ],
  sources: [
    { title: 'ISO 8601-1:2019, Date and time', url: 'https://www.iso.org/standard/70907.html' },
    {
      title: 'RFC 3339, Date and Time on the Internet',
      url: 'https://www.rfc-editor.org/rfc/rfc3339',
    },
    {
      title: 'RFC 5322, Internet Message Format, section 3.3',
      url: 'https://www.rfc-editor.org/rfc/rfc5322#section-3.3',
    },
  ],
  inputs: {
    dates: f.bulk({
      label: 'Dates',
      maxLength: 12000,
      help: 'One date per line, such as 2027-03-04, 4/3/2027, March 4, 2027, 2027-W09-4, or Thu, 04 Mar 2027 09:30 +0100.',
    }),
    order: f.choice({
      label: 'Ambiguous dates like 03/04/2027',
      options: {
        mdy: 'Month first (US)',
        dmy: 'Day first',
        none: 'Leave unresolved',
      },
      default: 'mdy',
    }),
    infer: f.boolean({
      label: 'Infer the order from the whole list',
      default: false,
      help: 'Lines that fit only one order, such as 25/12/2027 or Sat, 03/04/2027, decide it for ambiguous lines.',
    }),
    century: f.choice({
      label: 'Two-digit years',
      options: {
        refuse: 'Report as errors',
        pivot69: '1969 to 2068',
        pivot50: '1950 to 2049 (RFC 2822)',
        c2000: 'All in the 2000s',
        c1900: 'All in the 1900s',
      },
      default: 'refuse',
      advanced: true,
    }),
    utc: f.boolean({
      label: 'Convert times with an offset to UTC',
      default: false,
      advanced: true,
    }),
  },
  outputs: {
    verdict: f.text({ label: 'Result' }),
    parsed: f.integer({ label: 'Dates read' }),
    ambiguous: f.integer({ label: 'Ambiguous' }),
    failed: f.integer({ label: 'Unreadable' }),
    orderUsed: f.optional(f.text({ label: 'Order for ambiguous dates' })),
    rows: f.table({
      label: 'Dates',
      max: MAX_LINES,
      columns: {
        line: f.integer({ label: 'Line' }),
        input: f.text({ label: 'Input' }),
        iso: f.optional(f.text({ label: 'ISO 8601' })),
        status: f.choice({
          label: 'Status',
          options: {
            ok: 'OK',
            ambiguous: 'Ambiguous',
            inferred: 'Inferred',
            unresolved: 'Unresolved',
            error: 'Error',
          },
        }),
        alternative: f.optional(f.text({ label: 'Other reading' })),
        weekday: f.optional(f.text({ label: 'Weekday' })),
        note: f.optional(f.text({ label: 'Note' })),
      },
    }),
    normalized: f.code({
      label: 'Normalized dates',
      maxLength: 20000,
      help: 'One line per input line. Lines that could not be read are left blank.',
    }),
  },
  compute: ({ dates, order, infer, century, utc }) => {
    const lines = dates.split(/\r\n|\r|\n/);
    const items: { line: number; text: string; p: Parsed | string }[] = [];
    lines.forEach((raw, i) => {
      const text = raw.trim();
      if (!text) return;
      check(items.length < MAX_LINES, `Give at most ${MAX_LINES} dates at a time.`, 'dates');
      items.push({ line: i + 1, text, p: settle(parseLine(text, century), utc) });
    });
    check(items.length, 'Enter at least one date.', 'dates');

    let dmyOnly = 0;
    let mdyOnly = 0;
    for (const { p } of items) {
      if (typeof p === 'string' || p.day !== null) continue;
      if (p.mdy === null) dmyOnly++;
      else if (p.dmy === null) mdyOnly++;
    }
    let pick: 'dmy' | 'mdy' | 'none' = order;
    let inferred = false;
    const fallback = order === 'none' ? 'left unresolved' : `${NAMES[order]} by preference`;
    let orderUsed =
      order === 'none' ? 'None, left unresolved' : `${NAMES[order]} (your preference)`;
    if (infer) {
      if (dmyOnly > 0 !== mdyOnly > 0) {
        pick = dmyOnly ? 'dmy' : 'mdy';
        inferred = true;
        const n = dmyOnly || mdyOnly;
        orderUsed = `${NAMES[pick]} (inferred from ${n} ${n === 1 ? 'line' : 'lines'})`;
      } else
        orderUsed = `${dmyOnly ? 'The list mixes both orders' : 'No line settles the order'}, so ${fallback}`;
    }

    let parsed = 0;
    let ambiguous = 0;
    let failed = 0;
    const out: string[] = lines.map(() => '');
    const rows = items.map(({ line, text, p }) => {
      const row = {
        line,
        input: clip(text, 80),
        iso: null as string | null,
        status: 'ok' as 'ok' | 'ambiguous' | 'inferred' | 'unresolved' | 'error',
        alternative: null as string | null,
        weekday: null as string | null,
        note: null as string | null,
      };
      const fail = (why: string) => {
        failed++;
        return { ...row, status: 'error' as const, alternative: null, note: why };
      };
      if (typeof p === 'string') return fail(p);
      let day = p.day;
      let note = p.note || p.format;
      if (day === null) {
        const { dmy, mdy } = p;
        if (dmy === null || mdy === null) {
          day = (dmy ?? mdy)!;
          note = `Only ${NAMES[dmy === null ? 'mdy' : 'dmy']} fits`;
        } else if (dmy === mdy) {
          day = dmy;
          note = 'Same in either order';
        } else {
          ambiguous++;
          if (pick === 'none')
            return {
              ...row,
              status: 'unresolved' as const,
              alternative: `${render(p, mdy, utc) ?? 'out of range'} or ${render(p, dmy, utc) ?? 'out of range'}`,
              note: 'Could be month/day/year or day/month/year',
            };
          day = pick === 'dmy' ? dmy : mdy;
          row.status = inferred ? 'inferred' : 'ambiguous';
          row.alternative = render(p, pick === 'dmy' ? mdy : dmy, utc);
          note = `Read as ${NAMES[pick]}`;
        }
      }
      const clash = weekdayClash(p, day);
      if (clash) {
        if (row.status !== 'ok') ambiguous--;
        return fail(clash);
      }
      const iso = render(p, day, utc);
      if (iso === null) return fail(OUT);
      parsed++;
      out[line - 1] = iso;
      return {
        ...row,
        iso,
        weekday: WEEKDAYS[dow(dayNumber(iso.slice(0, 10)))],
        note,
      };
    });
    while (out.length && !lines[out.length - 1].trim()) out.pop();
    const total = items.length;
    const verdict =
      total === 1 && rows[0].iso
        ? rows[0].iso
        : `${parsed} of ${total} read${ambiguous ? `, ${ambiguous} ambiguous` : ''}`;
    return {
      verdict,
      parsed,
      ambiguous,
      failed,
      orderUsed: ambiguous ? orderUsed : null,
      rows,
      normalized: out.join('\n'),
    };
  },
  checks: {
    'Every line is accounted for': (o) =>
      o.parsed + o.failed + o.rows.filter((r) => r.status === 'unresolved').length ===
      o.rows.length,
  },
  probes: [{ dates: '1/2/2027 3:04pm +01:00\n'.repeat(400), utc: true, infer: true }],
  examples: [
    {
      title: 'Mixed export from several systems',
      inputs: {
        dates:
          '2027-03-04\n03/04/2027\n25/12/2027\nMarch 4, 2027 2:30 PM\nThu, 04 Mar 2027 09:15:00 +0100\n20270304\n2027-W09-4\n2027-02-30',
      },
      outputs: {
        parsed: 7,
        ambiguous: 1,
        failed: 1,
        rows: [
          { iso: '2027-03-04', weekday: 'Thursday' },
          { iso: '2027-03-04', status: 'ambiguous', alternative: '2027-04-03' },
          { iso: '2027-12-25' },
          { iso: '2027-03-04T14:30:00' },
          { iso: '2027-03-04T09:15:00+01:00' },
          { iso: '2027-03-04' },
          { iso: '2027-03-04' },
          { iso: null, status: 'error' },
        ],
      },
    },
    {
      title: 'Infer day-first order from a list',
      inputs: { dates: '05/06/2026\n19/06/2026\n02/07/2026', infer: true },
      outputs: {
        normalized: '2026-06-05\n2026-06-19\n2026-07-02',
        rows: [{ status: 'inferred', alternative: '2026-05-06' }, { status: 'ok' }, {}],
      },
    },
    {
      title: 'ISO week and ordinal dates',
      inputs: { dates: '2004-W53-6\n2008W013\n2009-W01-1\n2024-366\n2020061' },
      outputs: { normalized: '2005-01-01\n2008-01-02\n2008-12-29\n2024-12-31\n2020-03-01' },
    },
    {
      title: 'Email timestamps in UTC',
      inputs: {
        dates:
          'Fri, 21 Nov 1997 09:55:06 -0600\nTue, 1 Jul 2003 10:52:37 +0200\n2002-10-02T15:00:00.05Z',
        utc: true,
      },
      outputs: {
        normalized: '1997-11-21T15:55:06Z\n2003-07-01T08:52:37Z\n2002-10-02T15:00:00.05Z',
      },
    },
    {
      title: 'Unresolved dates and short years',
      inputs: { dates: '07/08/26\n13.08.26\n8 Aug 85', order: 'none', century: 'pivot69' },
      outputs: {
        parsed: 2,
        rows: [
          { status: 'unresolved', alternative: '2026-07-08 or 2026-08-07' },
          { iso: '2026-08-13' },
          { iso: '1985-08-08' },
        ],
      },
    },
  ],
  refusals: [{ inputs: { dates: '  \n ' }, message: 'at least one date' }],
});

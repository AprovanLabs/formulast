import { check, DAY, defineFormula, f, fromDayNumber, refuse, writeDateTime } from 'formulast';
import { writeCsv } from 'formulast/lib/csv';
import { FIRST, LAST, readStamp } from '../_shared/w1-cal';

interface Range {
  name: string;
  start: number;
  end: number;
}
interface Seg {
  start: number;
  end: number;
  who: number[];
}
const MAX_ROWS = 100;
const MAX_CONFLICTS = 200;
const TOP = (LAST + 1) * DAY - 1;

const span = () => ({
  start: f.text({ label: 'Start' }),
  end: f.text({ label: 'End' }),
  length: f.duration({ label: 'Length' }),
});

export default defineFormula({
  title: 'Interval overlap',
  summary:
    'Merges date or time ranges and reports conflicts, gaps, total coverage, and peak overlap.',
  about:
    'Use this for bookings, shifts, subscriptions, or project phases. Give every range as dates (2027-03-01) or every range as date-times (2027-03-01 09:00). By default an end date is included, so March 1 to March 3 covers three days and a range starting March 3 conflicts with it. Choose exclusive ends for stays counted in nights. Date-time ends are always exclusive, so 9:00 to 10:00 and 10:00 to 11:00 do not conflict. Ranges that touch are merged. A conflict is a stretch covered by one unchanging set of two or more ranges. Gaps and the coverage share are measured from the earliest start to the latest end. If date-times carry UTC offsets, all must, and results are in UTC. Up to 100 ranges; the first 200 conflicts are listed.',
  tags: [
    'dates',
    'overlapping dates',
    'merge intervals',
    'schedule conflict',
    'double booking',
    'date range overlap',
    'gaps between dates',
    'timeline',
  ],
  inputs: {
    ranges: f.table({
      label: 'Ranges',
      min: 1,
      max: MAX_ROWS,
      columns: {
        name: f.text({ label: 'Name', maxLength: 40, default: '' }),
        start: f.text({ label: 'Start', maxLength: 40, help: '2027-03-01 or 2027-03-01 09:00' }),
        end: f.text({ label: 'End', maxLength: 40, help: '2027-03-05 or 2027-03-05 17:30' }),
      },
    }),
    dateEnds: f.choice({
      label: 'End dates',
      options: {
        inclusive: 'Included (last day counts)',
        exclusive: 'Excluded (like a checkout day)',
      },
      default: 'inclusive',
      help: 'Applies to plain dates. The end of a date-time range is never included.',
    }),
  },
  headline: 'lead',
  outputs: {
    coveredDays: f.optional(f.integer({ label: 'Total coverage', unit: 'days' })),
    coveredTime: f.optional(f.duration({ label: 'Total coverage' })),
    lead: f.text({ label: 'Lead' }),
    conflictCount: f.integer({ label: 'Conflicts' }),
    peak: f.integer({ label: 'Peak concurrency' }),
    peakAt: f.text({ label: 'First peak' }),
    share: f.percent({ label: 'Share of the whole span covered', decimals: 1 }),
    convention: f.text({ label: 'How ends are read' }),
    merged: f.table({
      label: 'Merged ranges',
      columns: { ...span(), count: f.integer({ label: 'Ranges' }) },
    }),
    conflicts: f.table({
      label: 'Conflicts',
      max: MAX_CONFLICTS,
      columns: {
        ...span(),
        count: f.integer({ label: 'Ranges' }),
        names: f.text({ label: 'Involved' }),
      },
    }),
    gaps: f.table({ label: 'Gaps', columns: span() }),
    csv: f.code({ label: 'Merged ranges as CSV', syntax: 'csv' }),
    timeline: f.hidden(
      f.table({
        label: 'Timeline',
        max: 400,
        columns: {
          name: f.text({ label: 'Name' }),
          lane: f.text({ label: 'Lane' }),
          kind: f.text({ label: 'Kind' }),
          start: f.datetime({ label: 'Start' }),
          end: f.datetime({ label: 'End' }),
        },
      }),
    ),
  },
  chart: {
    type: 'timeline',
    table: 'timeline',
    label: 'name',
    start: 'start',
    end: 'end',
    lane: 'lane',
    group: 'kind',
  },
  compute: ({ ranges, dateEnds }) => {
    const read = (t: string, i: number, what: string) => {
      const s = readStamp(t);
      if (!s)
        return refuse(
          `Row ${i + 1}: write the ${what} as 2027-03-01 or 2027-03-01 09:00.`,
          'ranges',
        );
      check(!s.frac, `Row ${i + 1}: fractional seconds are not supported.`, 'ranges');
      return s;
    };
    const parsed = ranges.map((r, i) => [read(r.start, i, 'start'), read(r.end, i, 'end')]);
    const dates = parsed[0][0].sec === null;
    const zoned = parsed[0][0].off !== null;
    const incl = dates && dateEnds === 'inclusive';
    const list: Range[] = parsed.map(([a, b], i) => {
      for (const s of [a, b]) {
        check(
          (s.sec === null) === dates,
          `Row ${i + 1} mixes dates and date-times. Use one kind throughout.`,
          'ranges',
        );
        check(
          (s.off !== null) === zoned,
          `Row ${i + 1}: give every time a UTC offset or none of them.`,
          'ranges',
        );
      }
      const at = (s: typeof a) => s.day * DAY + (s.sec ?? 0) - (s.off ?? 0) * 60;
      const start = at(a);
      const end = at(b) + (incl ? DAY : 0);
      check(
        start >= FIRST * DAY && (dates || end <= TOP),
        `Row ${i + 1} falls outside years 1 to 9999 in UTC.`,
        'ranges',
      );
      check(
        end > start,
        incl
          ? `Row ${i + 1} ends before it starts.`
          : `Row ${i + 1} must end after it starts, because ends are excluded.`,
        'ranges',
      );
      return { name: ranges[i].name.trim() || `Range ${i + 1}`, start, end };
    });

    const show = (t: number) =>
      dates ? fromDayNumber(t / DAY) : writeDateTime(t) + (zoned ? 'Z' : '');
    const showEnd = (t: number) => show(incl ? t - DAY : t);
    const row = (s: { start: number; end: number }) => ({
      start: show(s.start),
      end: showEnd(s.end),
      length: s.end - s.start,
    });

    // Sweep over boundaries; ends sort before starts at the same instant.
    const ev: [number, number, number][] = [];
    list.forEach((r, i) => {
      ev.push([r.start, 1, i], [r.end, -1, i]);
    });
    ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const active = new Set<number>();
    const merged: { start: number; end: number; count: number }[] = [];
    const conflicts: Seg[] = [];
    let conflictCount = 0;
    let peak = 0;
    let peakSeg = { start: 0, end: 0 };
    for (let k = 0; k < ev.length; ) {
      const t = ev[k][0];
      let cur = merged[merged.length - 1];
      for (; k < ev.length && ev[k][0] === t; k++) {
        const [, d, i] = ev[k];
        if (d < 0) active.delete(i);
        else {
          active.add(i);
          if (!cur || cur.end < t) {
            cur = { start: t, end: t, count: 0 };
            merged.push(cur);
          }
          cur.count++;
          cur.end = Math.max(cur.end, list[i].end);
        }
      }
      if (k === ev.length) break;
      const next = ev[k][0];
      const n = active.size;
      if (n > peak) {
        peak = n;
        peakSeg = { start: t, end: next };
      } else if (n === peak && peakSeg.end === t) peakSeg.end = next;
      if (n > 1) {
        conflictCount++;
        if (conflicts.length < MAX_CONFLICTS)
          conflicts.push({ start: t, end: next, who: [...active].sort((x, y) => x - y) });
      }
    }
    const gaps = merged.slice(1).map((m, i) => ({ start: merged[i].end, end: m.start }));
    const covered = merged.reduce((s, m) => s + m.end - m.start, 0);
    const whole = merged[merged.length - 1].end - merged[0].start;
    const hit = new Set<number>();
    const order = list.map((_, i) => i).sort((x, y) => list[x].start - list[y].start);
    let far = -1;
    for (const i of order) {
      if (far >= 0 && list[i].start < list[far].end) {
        hit.add(i);
        hit.add(far);
      }
      if (far < 0 || list[i].end > list[far].end) far = i;
    }
    const bar = (name: string, lane: string, kind: string, s: { start: number; end: number }) => ({
      name,
      lane,
      kind,
      start: writeDateTime(s.start),
      end: writeDateTime(Math.min(s.end, TOP)),
    });
    const timeline = [
      ...merged.map((m) => bar('Covered', 'Summary', 'Covered', m)),
      ...gaps.map((g) => bar('Gap', 'Summary', 'Gap', g)),
      ...order
        .slice(0, 59)
        .map((i) =>
          bar(
            list[i].name,
            `${i + 1}. ${list[i].name}`,
            hit.has(i) ? 'Has conflict' : 'Clear',
            list[i],
          ),
        ),
    ];
    const names = (who: number[]) =>
      who
        .slice(0, 8)
        .map((i) => list[i].name)
        .join(', ') + (who.length > 8 ? ` and ${who.length - 8} more` : '');
    const mergedRows = merged.map((m) => ({ ...row(m), count: m.count }));
    return {
      coveredDays: dates ? covered / DAY : null,
      coveredTime: dates ? null : covered,
      lead: dates ? 'coveredDays' : 'coveredTime',
      conflictCount,
      peak,
      peakAt:
        show(peakSeg.start) === showEnd(peakSeg.end)
          ? show(peakSeg.start)
          : `${show(peakSeg.start)} to ${showEnd(peakSeg.end)}`,
      share: (covered / whole) * 100,
      convention:
        (dates
          ? incl
            ? 'End dates are included'
            : 'End dates are excluded'
          : `End times are excluded${zoned ? ', times in UTC' : ''}`) +
        (conflictCount > MAX_CONFLICTS ? `. First ${MAX_CONFLICTS} conflicts listed` : ''),
      merged: mergedRows,
      conflicts: conflicts.map((c) => ({ ...row(c), count: c.who.length, names: names(c.who) })),
      gaps: gaps.map(row),
      csv: writeCsv([
        ['start', 'end', dates ? 'days' : 'seconds', 'ranges'],
        ...mergedRows.map((m) => [m.start, m.end, dates ? m.length / DAY : m.length, m.count]),
      ]),
      timeline,
    };
  },
  checks: {
    'Merged ranges and gaps fill the span': (o) => {
      const c = o.merged.reduce((s, m) => s + m.length, 0);
      const g = o.gaps.reduce((s, m) => s + m.length, 0);
      return (
        o.gaps.length === o.merged.length - 1 && Math.abs((c / (c + g)) * 100 - o.share) < 1e-6
      );
    },
    'Conflicts imply overlap': (o) => o.conflictCount > 0 === o.peak > 1,
  },
  probes: [
    {
      ranges: Array.from({ length: 100 }, (_, i) => ({
        name: `R${i}`,
        start: `2027-01-01T${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`,
        end: `2027-01-02T${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`,
      })),
    },
    { ranges: [{ start: '0001-01-01', end: '9999-12-31' }] },
  ],
  examples: [
    {
      title: 'Team leave in March',
      inputs: {
        ranges: [
          { name: 'Ana', start: '2027-03-01', end: '2027-03-05' },
          { name: 'Ben', start: '2027-03-04', end: '2027-03-10' },
          { name: 'Chen', start: '2027-03-05', end: '2027-03-06' },
          { name: 'Dara', start: '2027-03-15', end: '2027-03-19' },
        ],
      },
      outputs: {
        coveredDays: 15,
        conflictCount: 3,
        peak: 3,
        peakAt: '2027-03-05',
        merged: [
          { start: '2027-03-01', end: '2027-03-10', count: 3 },
          { start: '2027-03-15', end: '2027-03-19', count: 1 },
        ],
        gaps: [{ start: '2027-03-11', end: '2027-03-14', length: 345600 }],
      },
    },
    {
      title: 'Meeting room bookings',
      inputs: {
        ranges: [
          { name: 'Standup', start: '2027-03-01 09:00', end: '2027-03-01 09:30' },
          { name: 'Planning', start: '2027-03-01 09:30', end: '2027-03-01 11:00' },
          { name: 'Interview', start: '2027-03-01 10:30', end: '2027-03-01 11:30' },
          { name: 'Review', start: '2027-03-01 14:00', end: '2027-03-01 15:00' },
        ],
      },
      outputs: {
        coveredTime: 12600,
        conflictCount: 1,
        conflicts: [
          { start: '2027-03-01T10:30', end: '2027-03-01T11:00', names: 'Planning, Interview' },
        ],
        gaps: [{ length: 9000 }],
      },
    },
    {
      title: 'Back-to-back hotel stays',
      inputs: {
        dateEnds: 'exclusive',
        ranges: [
          { name: 'Guest A', start: '2027-07-01', end: '2027-07-04' },
          { name: 'Guest B', start: '2027-07-04', end: '2027-07-08' },
        ],
      },
      outputs: { coveredDays: 7, conflictCount: 0, peak: 1, share: 100 },
    },
    {
      title: 'Maintenance windows across offsets',
      inputs: {
        ranges: [
          { name: 'Berlin', start: '2027-01-10T22:00+01:00', end: '2027-01-11T02:00+01:00' },
          { name: 'Chicago', start: '2027-01-10T17:00-06:00', end: '2027-01-10T21:00-06:00' },
        ],
      },
      outputs: {
        coveredTime: 21600,
        conflicts: [{ start: '2027-01-10T23:00Z', end: '2027-01-11T01:00Z' }],
      },
    },
  ],
  refusals: [
    { inputs: { ranges: [{ start: '2027-03-05', end: '2027-03-01' }] }, message: 'ends before' },
    {
      inputs: { ranges: [{ start: '2027-03-01', end: '2027-03-02 10:00' }] },
      message: 'mixes dates',
    },
  ],
});

import {
  check,
  dayNumber,
  defineFormula,
  f,
  fromDayNumber,
  isLeap,
  MONTHS,
  readDay,
  refuse,
  sum,
  WEEKDAYS,
  writeDay,
} from 'formulast';
import { parseCsv } from 'formulast/lib/csv';
import {
  blank,
  bounded,
  clip,
  decimalComma,
  delimiterOf,
  fitRows,
  headroom,
  inRange,
  MUTED,
  near,
  readNumber,
  rect,
  short,
  svg,
  svgOk,
  svgOutput,
  text,
  tipped,
  titleInput,
  trimmed,
} from '../_shared/w3-charts-svg';
import example from './example.txt';

const SHADES = ['#dfe5fb', '#b3c0f3', '#8fa2ee', '#3d57d0', '#1c329f'];
const EMPTY = '#efeee8';
const dow = (d: number) => (((d + 3) % 7) + 7) % 7;

const DATE = String.raw`(\d{4})[-/](\d{1,2})[-/](\d{1,2})`;
const TIME = String.raw`(?:[Tt ]\s*\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?[AaPp]\.?[Mm]\.?)?(?:\s?(?:[Zz]|[-+]\d{2}(?::?\d{2})?|(?!NAN|NIL|INF)[A-Z]{3,5}))?(?:\s?\[[^\]]*\]|\s?\([^)]*\))?)`;
const STAMP = new RegExp(`^${DATE}${TIME}?$`);
const SPACED = new RegExp(`^(${DATE.replace(/\(/g, '(?:')}${TIME}?)\\s+(\\S.*)$`);

/** A day number from YYYY-MM-DD, YYYY/M/D, or the date part of a timestamp. */
function dayOf(t: string): number | null {
  const m = STAMP.exec(t);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return readDay(iso) ? dayNumber(iso) : null;
}

/** Whether a first row names the columns. */
function isHeader(r: string[], comma: boolean): boolean {
  const [a, b] = [r[0].trim(), (r[1] ?? '').trim()];
  if (/^\d/.test(a)) return false;
  if (/\d/.test(a) && !/date|day|time|when|datum|fecha/i.test(a)) return false;
  if (readNumber(b, comma) === null) return true;
  // A year can head the values, as in "date,2026".
  return /^(?:19|20)\d\d$/.test(b) && /date|day|time|when|datum|fecha/i.test(a);
}

/** Rows of cells, with dates and values split at commas, tabs, semicolons, or spaces. */
function readRows(src: string): { rows: string[][]; skip: number; comma: boolean } {
  const lines = src.split(/\r\n?|\n/).filter((l) => l.trim());
  const isSpaced = (l: string) => {
    const t = l.trim();
    if (/[\t;|]/.test(t) || STAMP.test(t)) return false;
    const m = SPACED.exec(t);
    return m !== null && m[2][0] !== ',';
  };
  const lead = lines.slice(0, 2).find((l) => /^\s*\d{4}[-/]/.test(l));
  if (lead && (isSpaced(lead) || (STAMP.test(lead.trim()) && lines.some(isSpaced)))) {
    const rows = lines.map((l, i) => {
      const t = l.trim();
      const m = STAMP.test(t) ? null : SPACED.exec(t);
      if (m) return [m[1], m[2]];
      if (i === 0 && !/^\d/.test(t)) {
        const parts = t.split(/\s+/);
        return parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : parts;
      }
      return [t];
    });
    const comma = decimalComma(rows, ' ');
    return { rows, skip: rows.length > 1 && isHeader(rows[0], comma) ? 1 : 0, comma };
  }
  const delimiter = delimiterOf(src);
  let rows = parseCsv(src, delimiter, 'data');
  check(rows.length, 'Enter at least one date.', 'data');
  const comma = decimalComma(rows, delimiter);
  const skip = rows.length > 1 && isHeader(rows[0], comma) ? 1 : 0;
  if (delimiter === ',') {
    if (skip)
      rows = [rows[0], ...fitRows(rows.slice(1), rows[0].length, { at: 2, strict: true }).rows];
    else
      rows = rows.map((r) => {
        if (r.length <= 2) return r;
        const t = trimmed(r);
        if (t.length <= 2) return t;
        // Without a header, extra cells are one number only when all of them join up.
        const whole = t.slice(1).join(',');
        return /^[^,]+(?:,\d{3})+/.test(whole) && readNumber(whole) !== null ? [t[0], whole] : r;
      });
  }
  return { rows, skip, comma };
}

interface Run {
  from: number;
  to: number;
}

function draw(
  year: number,
  first: number,
  vals: (number | null)[],
  sunday: boolean,
  title: string | null,
) {
  const seen = vals.filter((v): v is number => v !== null);
  const [lo, hi] = [Math.min(...seen), Math.max(...seen)];
  const level = (v: number) => (hi === lo ? 2 : Math.round(((v - lo) / (hi - lo)) * 4));
  const rowOf = (d: number) => (dow(d) + (sunday ? 1 : 0)) % 7;
  const lead = rowOf(first);
  const [C, L] = [14, 48];
  const T = headroom(title) + 40;
  const W = L + 54 * C + 16;
  const H = T + 7 * C + 44;
  return bounded((tip) => {
    const body: string[] = [text(16, T - 22, String(year), { bold: true, size: 13 })];
    for (let m = 1; m <= 12; m++) {
      const at = dayNumber(writeDay({ year, month: m, day: 1 })) - first + lead;
      const col = Math.floor(at / 7) + (at % 7 && m > 1 ? 1 : 0);
      body.push(text(L + col * C, T - 8, MONTHS[m - 1].slice(0, 3), { fill: MUTED, size: 11 }));
    }
    for (const w of [0, 2, 4])
      body.push(
        text(L - 6, T + ((w + (sunday ? 1 : 0)) % 7) * C + 10, WEEKDAYS[w].slice(0, 3), {
          anchor: 'end',
          fill: MUTED,
          size: 11,
        }),
      );
    let empty = '';
    const cells: string[] = [];
    vals.forEach((v, i) => {
      const x = L + Math.floor((i + lead) / 7) * C;
      const y = T + ((i + lead) % 7) * C;
      if (v === null) empty += `M${x} ${y}h12v12h-12z`;
      else
        cells.push(
          tipped(
            rect(x, y, 12, 12, SHADES[level(v)]),
            tip(`${fromDayNumber(first + i)}: ${short(v)}`),
          ),
        );
    });
    if (empty) body.push(`<path d="${empty}" fill="${EMPTY}"/>`);
    body.push(...cells);
    const ky = T + 7 * C + 16;
    body.push(text(L, ky + 10, short(lo), { fill: MUTED, size: 11 }));
    const kx = L + 10 + short(lo).length * 7;
    SHADES.forEach((c, i) => {
      body.push(rect(kx + i * C, ky, 12, 12, c));
    });
    body.push(text(kx + 5 * C + 6, ky + 10, short(hi), { fill: MUTED, size: 11 }));
    return svg(W, H, body, title, `Calendar heatmap for ${year}`);
  });
}

export default defineFormula({
  title: 'Calendar heatmap',
  summary: 'Shades every day of a year by its value and finds streaks, gaps, and the busiest days.',
  about:
    'Paste one row per entry with a date written YYYY-MM-DD and a value, such as kilometers run, sales, or commits. Separate them with a comma, tab, semicolon, or space; semicolon files may use decimal commas. With dates alone, each row counts as 1. Rows on the same day are added together, and times after the date are ignored. One calendar year is shown, by default the year with the most rows (the later one on a tie). A day is active when its total is above the threshold, and a streak is a run of consecutive active days inside that year. The latest streak is the one that ends on the last active day. The longest gap counts inactive days between two active ones. Ties go to the earlier date. Shading runs evenly from the lowest to the highest daily total.',
  tags: [
    'calendar heatmap',
    'activity heatmap',
    'habit tracker',
    'streak counter',
    'contribution graph',
    'daily activity',
    'what is my longest streak',
    'how many days in a row',
  ],
  equation:
    'daily value = Σ values on that date\nactive day: daily value > threshold\nstreak = consecutive active days',
  inputs: {
    data: f.bulk({
      label: 'Dates and values',
      syntax: 'csv',
      maxLength: 30000,
      help: 'One row per entry: 2027-03-14,5. A header row is optional, and dates alone count as 1 each.',
    }),
    year: f.optional(
      f.integer({
        label: 'Year',
        min: 1000,
        max: 9999,
        help: 'Leave blank for the year with the most rows.',
      }),
    ),
    threshold: f.number({
      label: 'Active above',
      min: -1e12,
      max: 1e12,
      default: 0,
      help: 'A day counts toward streaks when its total is above this.',
    }),
    weekStart: f.choice({
      label: 'Weeks in the SVG start on',
      options: { monday: 'Monday', sunday: 'Sunday' },
      default: 'monday',
      advanced: true,
    }),
    title: titleInput(),
  },
  outputs: {
    longest: f.integer({ label: 'Longest streak in days' }),
    longestFrom: f.optional(f.date({ label: 'Longest streak began' })),
    longestTo: f.optional(f.date({ label: 'Longest streak ended' })),
    latest: f.integer({ label: 'Latest streak in days' }),
    total: f.number({ label: 'Total for the year' }),
    active: f.integer({ label: 'Active days' }),
    average: f.optional(f.number({ label: 'Average per active day' })),
    peak: f.date({ label: 'Highest day' }),
    peakValue: f.number({ label: 'Highest daily value' }),
    gap: f.optional(f.integer({ label: 'Longest gap in days' })),
    bestWeekday: f.text({ label: 'Weekday with the highest total' }),
    skipped: f.optional(f.integer({ label: 'Rows outside this year' })),
    months: f.table({
      label: 'By month',
      columns: {
        month: f.text({ label: 'Month' }),
        total: f.number({ label: 'Total' }),
        active: f.integer({ label: 'Active days' }),
      },
    }),
    streaks: f.table({
      label: 'Streaks, longest first',
      columns: {
        from: f.date({ label: 'From' }),
        to: f.date({ label: 'To' }),
        days: f.integer({ label: 'Days' }),
      },
    }),
    daily: f.hidden(
      f.table({
        label: 'Daily values',
        max: 366,
        columns: { day: f.date({ label: 'Day' }), value: f.number({ label: 'Value' }) },
      }),
    ),
    svg: svgOutput(),
  },
  chart: { type: 'calendar', table: 'daily', date: 'day', value: 'value' },
  compute: ({ data, year, threshold, weekStart, title }) => {
    const { rows, skip, comma } = readRows(data.trim());
    const single = rows.slice(skip).every((r) => r.length === 1);
    const entries: [number, number][] = [];
    const perYear = new Map<string, number>();
    for (let i = skip; i < rows.length; i++) {
      const r = rows[i];
      const cell = r[0].trim();
      const d = dayOf(cell);
      if (d === null)
        refuse(`Row ${i + 1}: "${clip(cell, 30)}" is not a date like 2027-03-14.`, 'data');
      check(cell >= '1000', `Row ${i + 1}: use dates from the year 1000 on.`, 'data');
      const raw = (r[1] ?? '').trim();
      if (!single && blank(raw)) continue;
      const v = single ? 1 : readNumber(raw, comma);
      if (v === null) refuse(`Row ${i + 1}: "${clip(raw, 30)}" is not a number.`, 'data');
      entries.push([d, inRange(v, 'data')]);
      const y = cell.slice(0, 4);
      perYear.set(y, (perYear.get(y) ?? 0) + 1);
    }
    check(entries.length, 'No row has a value.', 'data');
    let pick = '';
    for (const [y, c] of perYear)
      if (!pick || c > perYear.get(pick)! || (c === perYear.get(pick) && y > pick)) pick = y;
    const Y = year ?? Number(pick);
    const first = dayNumber(`${Y}-01-01`);
    const len = isLeap(Y) ? 366 : 365;
    const vals: (number | null)[] = new Array(len).fill(null);
    // How far rounding in a day's sum can stray.
    const dust: number[] = new Array(len).fill(0);
    let skipped = 0;
    for (const [d, v] of entries) {
      const i = d - first;
      if (i < 0 || i >= len) skipped++;
      else if (vals[i] === null) vals[i] = v;
      else {
        dust[i] += 4 * Number.EPSILON * (Math.abs(vals[i]!) + Math.abs(v));
        vals[i] = vals[i]! + v;
      }
    }
    check(skipped < entries.length, `No rows fall in ${Y}. The data has rows in ${pick}.`, 'year');

    const starts = MONTHS.map(
      (_, m) => dayNumber(writeDay({ year: Y, month: m + 1, day: 1 })) - first,
    );
    const months = MONTHS.map((month) => ({ month, total: 0, active: 0 }));
    const week = WEEKDAYS.map(() => -Infinity);
    const daily: { day: string; value: number }[] = [];
    const runs: Run[] = [];
    let [m, peak, active, activeSum] = [0, -1, 0, 0];
    vals.forEach((v, i) => {
      if (m < 11 && i >= starts[m + 1]) m++;
      if (v === null) return;
      daily.push({ day: fromDayNumber(first + i), value: v });
      months[m].total += v;
      const wd = dow(first + i);
      week[wd] = week[wd] === -Infinity ? v : week[wd] + v;
      if (peak < 0 || v > vals[peak]!) peak = i;
      if (v <= threshold + dust[i]) return;
      active++;
      activeSum += v;
      months[m].active++;
      const last = runs[runs.length - 1];
      if (last && last.to === i - 1) last.to = i;
      else runs.push({ from: i, to: i });
    });
    const size = (r: Run) => r.to - r.from + 1;
    const ranked = [...runs].sort((a, b) => size(b) - size(a) || a.from - b.from);
    const best = ranked[0];
    const date = (i: number) => fromDayNumber(first + i);
    let gap: number | null = null;
    for (let k = 1; k < runs.length; k++)
      gap = Math.max(gap ?? 0, runs[k].from - runs[k - 1].to - 1);
    return {
      longest: best ? size(best) : 0,
      longestFrom: best ? date(best.from) : null,
      longestTo: best ? date(best.to) : null,
      latest: runs.length ? size(runs[runs.length - 1]) : 0,
      total: sum(daily.map((d) => d.value)),
      active,
      average: active ? activeSum / active : null,
      peak: date(peak),
      peakValue: vals[peak]!,
      gap,
      bestWeekday: WEEKDAYS[week.indexOf(Math.max(...week))],
      skipped: skipped || null,
      months,
      streaks: ranked
        .slice(0, 200)
        .map((r) => ({ from: date(r.from), to: date(r.to), days: size(r) })),
      daily,
      svg: draw(Y, first, vals, weekStart === 'sunday', title),
    };
  },
  checks: {
    'Streaks cover every active day': (o) => sum(o.streaks.map((s) => s.days)) === o.active,
    'Months add up to the year': (o) =>
      near(sum(o.months.map((m) => m.total)), o.total, sum(o.daily.map((d) => Math.abs(d.value)))),
    'SVG fits': (o) => svgOk(o.svg),
  },
  probes: [
    {
      data: Array.from(
        { length: 366 },
        (_, i) => `${fromDayNumber(dayNumber('2028-01-01') + i)},${-1234.5 + i * 37.25}`,
      ).join('\n'),
      weekStart: 'sunday',
      title: 'Worst case',
    },
  ],
  examples: [
    {
      title: 'A year of running',
      inputs: { data: example, title: 'Kilometers run' },
      outputs: {
        longest: 21,
        longestFrom: '2027-06-09',
        longestTo: '2027-06-29',
        latest: 1,
        total: 1576.6,
        active: 211,
        average: 7.472038,
        peak: '2027-05-23',
        peakValue: 16.4,
        gap: 16,
        bestWeekday: 'Sunday',
      },
    },
    {
      title: 'Repeated dates and a threshold',
      inputs: {
        data: '2027-03-01,2\n2027-03-01,3\n2027-03-02,4\n2027-03-03,1\n2027-03-06,5\n2027-03-07,6\n2027-03-08,3\n2027-03-10,0',
        threshold: 2,
      },
      outputs: {
        longest: 3,
        latest: 3,
        total: 24,
        active: 5,
        average: 4.6,
        peak: '2027-03-07',
        gap: 3,
        bestWeekday: 'Monday',
        streaks: [
          { from: '2027-03-06', to: '2027-03-08', days: 3 },
          { from: '2027-03-01', to: '2027-03-02', days: 2 },
        ],
      },
    },
    {
      title: 'Dates only across two years',
      inputs: {
        data: '2026-12-31\n2027-01-01\n2027-01-02\n2027-01-02',
        year: 2027,
        weekStart: 'sunday',
      },
      outputs: { longest: 2, total: 3, peak: '2027-01-02', peakValue: 2, skipped: 1, gap: null },
    },
  ],
  refusals: [
    { inputs: { data: '03/04/2027,5' }, message: 'not a date' },
    { inputs: { data: '2027-03-04,5', year: 2025 }, message: 'No rows fall in 2025' },
  ],
});

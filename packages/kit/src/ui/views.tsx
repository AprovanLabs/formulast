// Declared views beyond x–y charts.
import { useState } from 'react';
import { DAY, HOUR, MINUTE, writeTime } from '../core/clock';
import {
  dayNumber,
  daysInMonth,
  fromDayNumber,
  MONTHS,
  parseDate,
  WEEKDAYS,
  weekday,
  writeDay,
} from '../core/dates';
import type { Spec, Values } from '../core/fields';
import { formatValue } from '../core/format';
import type { Calendar, Timeline } from '../core/formula';
import { groupsOf, Legend, linesOf, marksOf, onInk, place, type Row, Rule, ticks } from './pieces';

export const clip = (t: string, n: number) =>
  t.length > n ? `${t.slice(0, Math.max(1, n - 1)).trimEnd()}…` : t;
const dayText = (s: number) => {
  const d = parseDate(fromDayNumber(Math.floor(s / DAY)));
  return `${MONTHS[d.month - 1].slice(0, 3)} ${d.day}`;
};

const STEPS = [
  1,
  5,
  15,
  30,
  MINUTE,
  5 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
  2 * DAY,
  7 * DAY,
  14 * DAY,
];

/** Tick positions and labels along a stretch of time. */
function timeTicks(lo: number, hi: number, most: number): [number, string][] {
  const step = STEPS.find((s) => (hi - lo) / s <= most);
  const out: [number, string][] = [];
  if (step) {
    // Weeks start on Monday; 1970-01-01 was a Thursday.
    const shift = step >= 7 * DAY ? 4 * DAY : 0;
    for (let t = Math.ceil((lo - shift) / step) * step + shift; t <= hi; t += step)
      out.push([
        t,
        step >= DAY || (t % DAY === 0 && hi - lo > DAY && lo > 10 * DAY)
          ? dayText(t)
          : writeTime(t),
      ]);
    return out;
  }
  const months = (hi - lo) / (30.44 * DAY);
  const every =
    [1, 2, 3, 6, 12, 24, 60, 120, 240, 600, 1200, 2400, 12000].find((m) => months / m <= most) ??
    24000;
  const d = parseDate(fromDayNumber(Math.floor(lo / DAY)));
  for (let m = Math.ceil((d.year * 12 + d.month - 1) / every) * every; ; m += every) {
    const year = Math.floor(m / 12);
    if (year > 9999) break;
    const month = (m % 12) + 1;
    const t = dayNumber(writeDay({ year, month, day: 1 })) * DAY;
    if (t > hi) break;
    if (t >= lo)
      out.push([
        t,
        every >= 12
          ? String(year)
          : month === 1 || !out.length
            ? `${MONTHS[month - 1].slice(0, 3)} ${year}`
            : MONTHS[month - 1].slice(0, 3),
      ]);
  }
  return out;
}

const LANES = 60;

export function TimelineView({
  chart,
  columns,
  rows,
  values,
  width: W,
}: {
  chart: Timeline;
  columns: Record<string, Spec>;
  rows: Row[];
  values: Values;
  width: number;
}) {
  const s = columns[chart.start];
  const say = (k: string, r: Row) => formatValue(columns[k], r[k]);
  const spans = rows.flatMap((r) => {
    const a = place(r[chart.start]);
    let b = place(r[chart.end]);
    if (a === null || b === null) return [];
    if (s.kind === 'date') b += DAY;
    if (s.kind === 'time' && b < a) b += DAY;
    return [{ r, a, b: Math.max(a, b), name: say(chart.label, r) }];
  });
  if (!spans.length) return null;
  const rules = linesOf(chart.lines, values).filter((l) => !l.across);
  const ends = [...spans.flatMap((x) => [x.a, x.b]), ...rules.map((l) => l.v)];
  const lo = Math.min(...ends);
  let hi = Math.max(...ends);
  if (hi === lo) hi = lo + (s.kind === 'number' ? 1 : s.kind === 'date' ? DAY : HOUR);

  const lanes: { name: string; spans: typeof spans }[] = [];
  for (const x of spans) {
    const name = chart.lane ? say(chart.lane, x.r) : x.name;
    const lane = chart.lane ? lanes.find((l) => l.name === name) : undefined;
    if (lane) lane.spans.push(x);
    else lanes.push({ name, spans: [x] });
  }
  const shown = lanes.slice(0, LANES);
  const groups = groupsOf(columns, rows, chart.group);
  const narrow = W < 480;
  const chars = Math.min(narrow ? 40 : 24, Math.max(...shown.map((l) => l.name.length)));
  const L = narrow ? 4 : Math.max(60, chars * 7 + 14);
  const R = W - 16;
  const T = rules.some((l) => l.label) ? 22 : 4;
  const row = narrow ? 42 : 30;
  const B = T + shown.length * row;
  const H = B + 26;
  const x = (v: number) => L + ((v - lo) / (hi - lo)) * (R - L);
  const most = Math.max(2, Math.floor((R - L) / 80));
  const at = s.kind === 'number' ? ticks(lo, hi).filter((t) => t >= lo && t <= hi) : [];
  const said = marksOf(at, s);
  const marks: [number, string][] =
    s.kind === 'number' ? at.map((t, i) => [t, said[i]]) : timeTicks(lo, hi, most);

  return (
    <figure className="fx-chart fx-timeline">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={chart.title ?? `Timeline of ${columns[chart.label].label}`}
      >
        {marks.map(([t, text]) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={T} y2={B} stroke="#e9e8e2" />
            <text
              x={x(t)}
              y={H - 8}
              textAnchor={x(t) > W - 30 ? 'end' : x(t) < 24 ? 'start' : 'middle'}
            >
              {text}
            </text>
          </g>
        ))}
        {shown.map((lane, i) => {
          const top = T + i * row + (narrow ? 18 : 6);
          return (
            <g key={i}>
              <text
                className="fx-lane"
                x={narrow ? L : L - 10}
                y={narrow ? top - 5 : top + 13}
                textAnchor={narrow ? 'start' : 'end'}
              >
                {clip(lane.name, chars)}
              </text>
              {lane.spans.map((sp, j) => {
                const w = Math.max(3, x(sp.b) - x(sp.a));
                const room = Math.floor((w - 10) / 7);
                return (
                  <g key={j}>
                    <rect x={x(sp.a)} y={top} width={w} height={18} rx={3} fill={groups.ink(sp.r)}>
                      <title>{`${sp.name}: ${say(chart.start, sp.r)} – ${say(chart.end, sp.r)}`}</title>
                    </rect>
                    {chart.lane && room >= 3 && (
                      <text
                        className="fx-in"
                        x={x(sp.a) + 6}
                        y={top + 13}
                        style={{ fill: onInk(groups.ink(sp.r)) }}
                      >
                        {clip(sp.name, room)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
        {rules.map((l, i) => (
          <g key={i}>
            <Rule
              across={false}
              at={x(l.v)}
              box={[L, T - (l.label ? 20 : 0), R, B]}
              label={l.label}
            />
            <Rule top across={false} at={x(l.v)} box={[L, T - 20, R, B]} label={l.label} />
          </g>
        ))}
      </svg>
      {(chart.group || lanes.length > LANES || (s.kind === 'number' && s.unit)) && (
        <figcaption>
          <Legend names={groups.names} />
          {lanes.length > LANES && (
            <span>
              Showing {LANES} of {lanes.length} rows
            </span>
          )}
          {s.kind === 'number' && (
            <span className="fx-axis">
              {s.label}
              {s.unit && s.format !== 'duration' ? ` (${s.unit})` : ''}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export const SHADES = ['#dfe5fb', '#b3c0f3', '#8fa2ee', '#3d57d0', '#1c329f'];

export function CalendarView({
  chart,
  columns,
  rows,
  width,
}: {
  chart: Calendar;
  columns: Record<string, Spec>;
  rows: Row[];
  width: number;
}) {
  const [page, setPage] = useState(0);
  const [picked, pick] = useState<string | null>(null);
  const days = new Map<string, Row[]>();
  for (const r of rows) {
    const v = r[chart.date];
    if (typeof v !== 'string') continue;
    const d = v.slice(0, 10);
    const list = days.get(d);
    if (list) list.push(r);
    else days.set(d, [r]);
  }
  if (!days.size) return null;
  const keys = [...days.keys()].sort();
  const index = (d: string) => +d.slice(0, 4) * 12 + +d.slice(5, 7) - 1;
  const first = index(keys[0]);
  const count = index(keys[keys.length - 1]) - first + 1;
  const { label, value } = chart;
  const listed = !!label && count <= 3;
  // Narrow screens list entries under the months.
  const roomy = listed && width >= 480;
  const per = listed ? 3 : 12;
  const pages = Math.ceil(count / per);
  const now = Math.min(page, pages - 1);
  const groups = groupsOf(columns, rows, chart.group);

  const total = (list: Row[]) =>
    list.reduce((t, r) => t + (typeof r[value!] === 'number' ? (r[value!] as number) : 0), 0);
  const totals = value ? [...days.values()].map(total) : [];
  const [lo, hi] = [Math.min(...totals), Math.max(...totals)];
  const shade = (v: number) =>
    hi === lo ? 2 : Math.round(((v - lo) / (hi - lo)) * (SHADES.length - 1));
  const what = (r: Row, brief = false) => {
    const at = String(r[chart.date]);
    return [
      at.length > 10 ? at.slice(11) : '',
      label ? formatValue(columns[label], r[label]) : '',
      value ? formatValue(columns[value], r[value]) : '',
      chart.group && chart.group !== label && !(brief && label) ? groups.of(r) : '',
    ]
      .filter(Boolean)
      .join(' ');
  };
  const tell = (d: string) =>
    `${formatValue({ kind: 'date', label: '' }, d)}: ${
      days
        .get(d)!
        .map((r) => what(r))
        .filter(Boolean)
        .join('; ') || 'marked'
    }`;

  const months = Array.from(
    { length: Math.min(per, count - now * per) },
    (_, i) => first + now * per + i,
  );
  return (
    <figure
      className="fx-chart fx-cal"
      data-roomy={roomy || undefined}
      aria-label={chart.title ?? 'Calendar'}
    >
      <div className="fx-months">
        {months.map((m) => {
          const year = Math.floor(m / 12);
          const month = (m % 12) + 1;
          const lead = weekday(writeDay({ year, month, day: 1 }));
          return (
            <div key={m} className="fx-month">
              <div className="fx-label">
                {MONTHS[month - 1]} {year}
              </div>
              <div className="fx-days">
                {WEEKDAYS.map((w) => (
                  <span key={w} className="fx-wd" aria-hidden="true">
                    {w.slice(0, roomy ? 3 : 1)}
                  </span>
                ))}
                {Array.from({ length: lead }, (_, i) => (
                  <span key={`_${i}`} />
                ))}
                {Array.from({ length: daysInMonth(year, month) }, (_, i) => {
                  const d = writeDay({ year, month, day: i + 1 });
                  const list = days.get(d);
                  if (!list)
                    return (
                      <span key={d} className="fx-day">
                        {i + 1}
                      </span>
                    );
                  const level = value ? shade(total(list)) : -1;
                  const ink = value ? SHADES[level] : groups.ink(list[0]);
                  const filled = !!value;
                  const style = filled
                    ? { background: ink, color: onInk(ink) }
                    : roomy
                      ? { borderColor: ink }
                      : {
                          background: `color-mix(in srgb, ${ink} 22%, #fff)`,
                          boxShadow: `inset 0 -4px ${ink}`,
                        };
                  return (
                    <button
                      key={d}
                      type="button"
                      className="fx-day"
                      style={style}
                      title={tell(d)}
                      aria-label={roomy ? undefined : tell(d)}
                      aria-pressed={picked === d}
                      onClick={() => pick(picked === d ? null : d)}
                    >
                      <span>{i + 1}</span>{' '}
                      {roomy &&
                        list.slice(0, 3).map((r, k) => (
                          <small
                            key={k}
                            style={filled ? undefined : { borderColor: groups.ink(r) }}
                          >
                            {what(r, true)}{' '}
                          </small>
                        ))}
                      {roomy && list.length > 3 && <small>+{list.length - 3} more</small>}
                      {roomy && <span className="fx-unseen">{tell(d)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {pages > 1 && (
        <div className="fx-acts">
          <button
            type="button"
            className="fx-link"
            disabled={!now}
            onClick={() => setPage(now - 1)}
          >
            Earlier
          </button>
          <button
            type="button"
            className="fx-link"
            disabled={now >= pages - 1}
            onClick={() => setPage(now + 1)}
          >
            Later
          </button>
        </div>
      )}
      {picked && days.has(picked) && <p className="fx-picked">{tell(picked)}</p>}
      {listed && !roomy && (
        <ul className="fx-agenda">
          {keys.slice(0, LANES).map((d) => (
            <li key={d}>
              <b>{dayText(place(d)!)}</b>
              <span>
                {days.get(d)!.map((r, k) => (
                  <span key={k} style={{ borderColor: value ? undefined : groups.ink(r) }}>
                    {what(r)}
                  </span>
                ))}
              </span>
            </li>
          ))}
          {keys.length > LANES && <li>+{keys.length - LANES} more days</li>}
        </ul>
      )}
      {(value || chart.group) && (
        <figcaption>
          <Legend names={groups.names} />
          {value && (
            <span>
              {columns[value].label}: {formatValue(columns[value], lo)}
              <span className="fx-scale" aria-hidden="true">
                {SHADES.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              {formatValue(columns[value], hi)}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

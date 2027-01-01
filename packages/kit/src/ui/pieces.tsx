import { isValidElement, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { DAY } from '../core/clock';
import type { Grid, Spec, Value, Values } from '../core/fields';
import { cellText, currencySign, formatNumber, formatValue } from '../core/format';
import type { AnyChart, Chart as ChartSpec, RefLine } from '../core/formula';
import { momentOf } from '../lib/clock';
import { useAround } from './host';
import { CalendarView, TimelineView } from './views';

export type Row = Record<string, Value>;

/** Whether a value reads as one number, which shouldn't break in the middle. */
function numeric(v: ReactNode, most = 32): boolean {
  if (typeof v === 'number') return true;
  if (isValidElement<{ children?: ReactNode }>(v)) return numeric(v.props.children, most);
  return (
    typeof v === 'string' &&
    v.length <= most &&
    /^[-−+]?[$€£¥]?[-−]?\d[\d,.]*(e[-+]?\d+)?( ?[^\s\d][^\s]{0,15})?$/.test(v)
  );
}

/** Roughly how many characters a value shows. */
function lengthOf(v: ReactNode): number {
  if (typeof v === 'string' || typeof v === 'number') return String(v).length;
  if (Array.isArray(v)) return v.reduce((n: number, x) => n + lengthOf(x), 0);
  if (isValidElement<{ children?: ReactNode }>(v)) return lengthOf(v.props.children);
  return 0;
}

/** The headline result. Long values are set smaller so they fit. */
export function Headline({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  const n = lengthOf(value);
  const one = numeric(value, 26);
  const size = n > 60 ? 'xl' : n > 26 ? 'l' : n > (one ? 13 : 18) ? 'm' : undefined;
  return (
    <div className="fx-headline">
      <div className="fx-label">{label}</div>
      <div className={one ? 'fx-big fx-n' : 'fx-big'} data-size={size}>
        {value}
      </div>
      {note && <div className="fx-muted">{note}</div>}
    </div>
  );
}

/** Label and value pairs, one per line. */
export function Figures({
  items,
}: {
  items: { label: string; value: ReactNode; help?: string }[];
}) {
  if (!items.length) return null;
  return (
    <dl className="fx-figures">
      {items.map((i, n) => (
        <div key={n}>
          <dt title={i.help}>{i.label}</dt>
          <dd className={numeric(i.value) ? 'fx-n' : undefined}>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="fx-note">{children}</p>;
}

export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="fx-section">
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}

export function Table({ columns, rows }: { columns: Record<string, Spec>; rows: Row[] }) {
  // A column with nothing in it only takes room.
  const filled = Object.keys(columns).filter(
    (k) => !rows.length || rows.some((r) => r[k] !== null && r[k] !== undefined),
  );
  const keys = filled.length ? filled : Object.keys(columns);
  const cls = (k: string) => (columns[k].kind === 'number' ? 'fx-num' : undefined);
  return (
    <div className="fx-scroll">
      <table className="fx-table">
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k} className={cls(k)} scope="col">
                {columns[k].label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k} className={cls(k)}>
                  {formatValue(columns[k], r[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A grid of values. */
export function GridTable({ spec, grid }: { spec: Spec; grid: Grid }) {
  const num = grid.columns.map((_, j) =>
    spec.of ? spec.of.kind === 'number' : grid.rows.some((r) => typeof r[j] === 'number'),
  );
  const cls = (j: number) => (num[j] ? 'fx-num' : undefined);
  return (
    <div className="fx-scroll">
      <table className="fx-table">
        <thead>
          <tr>
            {grid.labels && <th scope="col" aria-label="Row" />}
            {grid.columns.map((c, j) => (
              <th key={j} className={cls(j)} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((r, i) => (
            <tr key={i}>
              {grid.labels && <th scope="row">{grid.labels[i]}</th>}
              {r.map((c, j) => (
                <td key={j} className={cls(j)}>
                  {cellText(spec, c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Text exactly as it is, in a monospace block. */
export function Code({ text, label }: { text: string; label?: string }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling block must take focus
    <section className="fx-block" tabIndex={0} aria-label={label}>
      <pre>{text}</pre>
    </section>
  );
}

const INKS = ['#2340c8', '#e0662a', '#1f8a70', '#8a8fa3'];
export const MORE_INKS = [...INKS, '#f0b400', '#8c4fc4', '#8fa2ee', '#f2a98a'];

/** Colors for the groups in one column. */
export function groupsOf(columns: Record<string, Spec>, rows: Row[], k?: string) {
  const names: string[] = [];
  const of = (r: Row) => (k ? formatValue(columns[k], r[k]) : '');
  if (k) for (const r of rows) if (!names.includes(of(r))) names.push(of(r));
  return {
    names,
    of,
    ink: (r: Row) => (k ? MORE_INKS[names.indexOf(of(r)) % MORE_INKS.length] : INKS[0]),
  };
}

/** A text color readable on one of the inks. */
export function onInk(ink: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(ink.slice(i, i + 2), 16) / 255;
    return c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000' : '#fff';
}

export function Legend({ names }: { names: string[] }) {
  return names.slice(0, 16).map((n, i) => (
    <span key={n}>
      <i style={{ background: MORE_INKS[i % MORE_INKS.length] }} />
      {n}
    </span>
  ));
}

/** A position along an axis: a number, or seconds for dates and times. */
export const place = (v: Value | undefined): number | null =>
  typeof v === 'number' ? v : typeof v === 'string' ? momentOf(v) : null;

/** Reference lines with their positions filled in. */
export function linesOf(lines: RefLine[] | undefined, values: Values) {
  return (lines ?? []).flatMap((l) => {
    const at = l.y ?? l.x;
    const v = place(typeof at === 'string' ? values[at] : at);
    return v === null ? [] : [{ across: l.y !== undefined, v, label: l.label ?? '' }];
  });
}

/** A dashed line, or with `top` its label, which goes over the data. */
export function Rule({
  across,
  at,
  box: [L, T, R, B],
  label,
  top,
}: {
  across: boolean;
  at: number;
  box: number[];
  label: string;
  top?: boolean;
}) {
  const late = at > (L + R) / 2;
  if (top)
    return label ? (
      <g className="fx-rule">
        <text
          x={across ? R - 4 : at + (late ? -5 : 5)}
          y={across ? (at - T < 16 ? at + 14 : at - 5) : T + 11}
          textAnchor={across || late ? 'end' : 'start'}
        >
          {label}
        </text>
      </g>
    ) : null;
  return (
    <g className="fx-rule">
      <line
        x1={across ? L : at}
        x2={across ? R : at}
        y1={across ? at : T}
        y2={across ? at : B}
        stroke="#3a4260"
        strokeWidth={1.25}
        strokeDasharray="5 4"
      />
    </g>
  );
}

export function ticks(lo: number, hi: number) {
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const start = Math.floor(lo / step + 1e-9) * step;
  const out: number[] = [];
  for (let v = start; v < hi + step - step * 1e-6; v += step)
    out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

function decades(lo: number, hi: number) {
  const a = Math.floor(Math.log10(lo) + 1e-9);
  const b = Math.max(a + 1, Math.ceil(Math.log10(hi) - 1e-9));
  const every = Math.ceil((b - a) / 5);
  const out: number[] = [];
  for (let e = a; e < b + every; e += every) out.push(Number(`1e${e}`));
  return out;
}

export function short(v: number, s: Spec) {
  const a = Math.abs(v);
  if (s.format === 'duration') {
    if (v === 0) return '0';
    const [d, u] = a >= DAY ? [DAY, 'd'] : a >= 3600 ? [3600, 'h'] : a >= 60 ? [60, 'm'] : [1, 's'];
    return `${formatNumber(Number((v / (d as number)).toPrecision(3)))}${u}`;
  }
  if (s.grouping === false || (s.integer && a < 1e4 && !s.format))
    return formatNumber(v, s.grouping === false ? s : { ...s, decimals: 0 });
  const [d, u] =
    a >= 1e12
      ? [1e12, 'T']
      : a >= 1e9
        ? [1e9, 'B']
        : a >= 1e6
          ? [1e6, 'M']
          : a >= 1e4
            ? [1e3, 'k']
            : [1, ''];
  const n =
    a >= 1e15
      ? a.toExponential(1).replace('.0e', 'e').replace('e+', 'e')
      : formatNumber(Number((a / (d as number)).toPrecision(3))) + u;
  const sign = v < 0 ? '-' : '';
  return s.format === 'money'
    ? `${sign}${currencySign(s)}${n}`
    : s.format === 'percent'
      ? `${sign}${n}%`
      : sign + n;
}

interface ChartProps {
  chart: AnyChart;
  columns: Record<string, Spec>;
  rows: Row[];
  /** Values that reference lines name. Defaults to those of the run on show. */
  values?: Values;
}

/** Draws a declared chart of a table. */
export function Chart({ chart, columns, rows, values }: ChartProps) {
  const around = useAround();
  const all = values ?? { ...around.inputs, ...around.outputs };
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => el.clientWidth && setWidth(Math.max(260, Math.min(900, el.clientWidth)));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={box}>
      {chart.type === 'timeline' ? (
        <TimelineView chart={chart} columns={columns} rows={rows} values={all} width={width} />
      ) : chart.type === 'calendar' ? (
        <CalendarView chart={chart} columns={columns} rows={rows} width={width} />
      ) : (
        <Plot chart={chart} columns={columns} rows={rows} values={all} width={width} />
      )}
    </div>
  );
}

function Plot({
  chart,
  columns,
  rows,
  values,
  width: W,
}: {
  chart: ChartSpec;
  columns: Record<string, Spec>;
  rows: Row[];
  values: Values;
  width: number;
}) {
  if (!rows.length) return null;
  const dots = chart.type === 'scatter';
  const H = (W < 420 ? 200 : 240) + (dots ? 60 : 0);
  const bands = chart.bands ?? [];
  const series = [...chart.y, ...bands.flat(), ...(chart.trend ? [chart.trend] : [])];
  const data = rows
    .flatMap((r) => series.map((k) => r[k]))
    .filter((v): v is number => typeof v === 'number');
  if (!data.length) return null;
  const rules = linesOf(chart.lines, values);
  const all = [...data, ...rules.filter((l) => l.across).map((l) => l.v)];
  const log = chart.scale === 'log' && all.some((v) => v > 0);
  const vals = log ? all.filter((v) => v > 0) : all;
  const [min, max] = [Math.min(...vals), Math.max(...vals)];
  const ys = log
    ? decades(min, max)
    : chart.scale === 'fit' || (dots && !chart.scale)
      ? ticks(min, max)
      : ticks(Math.min(0, min), Math.max(max, chart.type === 'bar' ? 0 : -Infinity));
  const first = columns[series[0]];
  let marks = ys.map((t) => short(t, first));
  // A narrow range far from zero needs more digits than short labels keep.
  if (new Set(marks).size < marks.length) {
    const step = Math.abs(ys[1] - ys[0]);
    const decimals = Math.max(0, Math.min(12, 1 - Math.floor(Math.log10(step))));
    marks = ys.map((t) => formatValue({ ...first, unit: undefined, integer: false, decimals }, t));
  }
  const L = Math.max(40, Math.min(96, 14 + 7 * Math.max(...marks.map((m) => m.length))));
  const [R, T, B] = [dots ? 20 : 12, dots && chart.label ? 24 : 10, 26];
  const at = log ? Math.log10 : (v: number) => v;
  const [lo, hi] = [at(ys[0]), at(ys[ys.length - 1])];
  const y = (v: number) => T + (1 - (at(v) - lo) / (hi - lo)) * (H - T - B);
  const drawn = (v: Value) => typeof v === 'number' && (!log || v > 0);
  const xs = columns[chart.x];
  const upright = rules.filter((l) => !l.across);
  // Dates and times keep their true spacing once a line has to sit among them.
  const timed = upright.length > 0 && xs.kind !== 'number';
  const pos = (i: number) => (timed ? place(rows[i][chart.x]) : rows[i][chart.x]) as number;
  const numeric =
    chart.type !== 'bar' && (xs.kind === 'number' || timed) && (rows.length > 1 || dots);
  const xlog = chart.xScale === 'log' && numeric && rows.some((_, i) => pos(i) > 0);
  const along = xlog ? (v: number) => Math.log10(Math.max(v, 1e-300)) : (v: number) => v;
  let [x0, x1] = [pos(0), pos(rows.length - 1)];
  let xt: number[] = [];
  if (numeric && (dots || xlog || upright.length)) {
    const seen = [...rows.map((_, i) => pos(i)), ...upright.map((l) => l.v)].filter(
      (v) => typeof v === 'number' && (!xlog || v > 0),
    );
    const [a, b] = [Math.min(...seen), Math.max(...seen)];
    if (dots || xlog) {
      xt = xlog ? decades(a, b) : ticks(a, b);
      [x0, x1] = [xt[0], xt[xt.length - 1]];
    } else [x0, x1] = x1 < x0 ? [b, a] : [a, b];
  }
  const band = (W - L - R) / rows.length;
  const px = (v: number) => L + ((along(v) - along(x0)) / (along(x1) - along(x0))) * (W - L - R);
  const x = (i: number) =>
    chart.type === 'bar'
      ? L + band * (i + 0.5)
      : numeric && x1 !== x0
        ? px(pos(i))
        : L + (rows.length === 1 ? 0.5 : i / (rows.length - 1)) * (W - L - R);
  const clip = Math.max(6, Math.min(16, Math.floor(band / 7)));
  const oneDay =
    xs.kind === 'datetime' &&
    rows.every((r) => String(r[chart.x]).slice(0, 10) === String(rows[0][chart.x]).slice(0, 10));
  const label = (v: Value) => {
    if (xs.kind === 'number') return short(v as number, xs);
    const t =
      xs.kind === 'datetime' && typeof v === 'string' && oneDay ? v.slice(11) : formatValue(xs, v);
    const most = chart.type === 'bar' ? Math.max(clip, 10) : 12;
    return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t;
  };
  const labels = xt.length ? [] : rows.map((r) => label(r[chart.x]));
  const span = 7 * Math.max(...labels.map((t) => t.length)) + 10;
  const every = Math.max(1, Math.ceil(span / ((W - L - R) / Math.max(1, rows.length))));
  const anchor = (i: number) => {
    if (chart.type === 'bar') return 'middle';
    const half = 3.5 * labels[i].length;
    return x(i) - half < L - 8 ? 'start' : x(i) + half > W ? 'end' : 'middle';
  };
  // Unevenly spaced points can still crowd, so a label that would overlap is left out.
  let edge = -Infinity;
  const placed = labels.map((t, i) => {
    if (i % every) return false;
    if (numeric && x1 < x0) return true;
    const w = 7 * t.length;
    const a = anchor(i);
    const left = a === 'start' ? x(i) : a === 'end' ? x(i) - w : x(i) - w / 2;
    if (left < edge) return false;
    edge = left + w + 6;
    return true;
  });
  const ruled = (top: boolean) =>
    rules.map((l, i) =>
      (l.across ? drawn(l.v) : numeric && x1 !== x0 && (!xlog || l.v > 0)) ? (
        <Rule
          key={i}
          across={l.across}
          at={l.across ? y(l.v) : px(l.v)}
          box={[L, T, W - R, H - B]}
          label={l.label}
          top={top}
        />
      ) : null,
    );
  return (
    <figure className="fx-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          chart.title ??
          `${(chart.y.length ? chart.y : series).map((k) => columns[k].label).join(', ')} by ${xs.label}`
        }
      >
        {ys.map((t, i) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#a3a6b5' : '#e9e8e2'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">
              {marks[i]}
            </text>
          </g>
        ))}
        {xt.map((t, i) => (
          <g key={t}>
            {dots && <line x1={px(t)} x2={px(t)} y1={T} y2={H - B} stroke="#e9e8e2" />}
            <text x={px(t)} y={H - 8} textAnchor={i === xt.length - 1 ? 'end' : 'middle'}>
              {short(t, xs)}
            </text>
          </g>
        ))}
        {labels.map((t, i) =>
          placed[i] ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor={anchor(i)}>
              {t}
            </text>
          ) : null,
        )}
        {chart.type === 'line' && chart.y.length === 1 && !log && lo === 0 && (
          <path
            fill={INKS[0]}
            fillOpacity={0.1}
            d={
              rows.every((r) => drawn(r[chart.y[0]]))
                ? `M${x(0)} ${y(0)}${rows.map((r, i) => `L${x(i).toFixed(1)} ${y(r[chart.y[0]] as number).toFixed(1)}`).join('')}L${x(rows.length - 1)} ${y(0)}Z`
                : ''
            }
          />
        )}
        {bands.map(([a, b], j) => {
          const ok = rows.flatMap((r, i) => (drawn(r[a]) && drawn(r[b]) ? [i] : []));
          const pt = (i: number, k: string) =>
            `${x(i).toFixed(1)} ${y(rows[i][k] as number).toFixed(1)}`;
          return (
            <path
              key={j}
              fill={INKS[0]}
              fillOpacity={0.16}
              d={
                ok.length
                  ? `M${[...ok.map((i) => pt(i, b)), ...ok.reverse().map((i) => pt(i, a))].join('L')}Z`
                  : ''
              }
            />
          );
        })}
        {ruled(false)}
        {dots && <Dots chart={chart} columns={columns} rows={rows} x={x} y={y} drawn={drawn} />}
        {!dots &&
          chart.y.map((k, j) =>
            chart.type === 'bar' ? (
              <g key={k} fill={INKS[j]}>
                {rows.map((r, i) => {
                  const v = r[k];
                  if (typeof v !== 'number') return null;
                  const w = Math.min(48, (band * 0.72) / chart.y.length);
                  const left = x(i) - (w * chart.y.length) / 2 + j * w;
                  return (
                    <rect
                      key={i}
                      x={left}
                      width={Math.max(1, w - (chart.y.length > 1 ? 1 : 0))}
                      y={Math.min(y(v), y(0))}
                      height={Math.max(0.5, Math.abs(y(v) - y(0)))}
                      rx={Math.min(3, w / 4)}
                    >
                      <title>{`${formatValue(xs, r[chart.x])}: ${formatValue(columns[k], v)}`}</title>
                    </rect>
                  );
                })}
              </g>
            ) : (
              <path
                key={k}
                fill="none"
                stroke={INKS[j]}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={j === 3 ? '4 3' : undefined}
                d={rows
                  .map((r, i) =>
                    drawn(r[k])
                      ? `${i && drawn(rows[i - 1][k]) ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[k] as number).toFixed(1)}`
                      : '',
                  )
                  .join('')}
              />
            ),
          )}
        {ruled(true)}
      </svg>
      <figcaption>
        {chart.group && <Legend names={groupsOf(columns, rows, chart.group).names} />}
        {bands.map(([a, b], j) => (
          <span key={j}>
            <i style={{ background: INKS[0], opacity: 0.25 + 0.2 * j }} />
            {columns[a].label} – {columns[b].label}
          </span>
        ))}
        {chart.trend && (
          <span>
            <i style={{ background: '#3a4260' }} />
            {columns[chart.trend].label}
          </span>
        )}
        {!chart.group &&
          chart.y.map((k, j) => (
            <span key={k}>
              <i style={{ background: INKS[j] }} />
              {columns[k].label}
              {columns[k].unit && columns[k].format !== 'duration' ? ` (${columns[k].unit})` : ''}
            </span>
          ))}
        <span className="fx-axis">
          {xs.label}
          {xs.unit && xs.format !== 'duration' ? ` (${xs.unit})` : ''}
        </span>
      </figcaption>
    </figure>
  );
}

function Dots({
  chart,
  columns,
  rows,
  x,
  y,
  drawn,
}: {
  chart: ChartSpec;
  columns: Record<string, Spec>;
  rows: Row[];
  x: (i: number) => number;
  y: (v: number) => number;
  drawn: (v: Value) => boolean;
}) {
  const groups = groupsOf(columns, rows, chart.group);
  const xs = columns[chart.x];
  const ok = (i: number) =>
    typeof rows[i][chart.x] === 'number' &&
    (chart.xScale !== 'log' || (rows[i][chart.x] as number) > 0);
  const size = (r: Row) => Math.max(0, Number(chart.size ? r[chart.size] : 0) || 0);
  const big = Math.max(0, ...rows.map(size));
  const base = rows.length > 300 ? 2.5 : rows.length > 80 ? 3.5 : 5;
  const radius = (r: Row) => (big > 0 ? 3 + 13 * Math.sqrt(size(r) / big) : base);
  const { trend, label } = chart;
  const order = rows.map((_, i) => i).filter(ok);
  const line = trend
    ? order
        .filter((i) => drawn(rows[i][trend]))
        .sort((a, b) => x(a) - x(b))
        .map(
          (i, n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)} ${y(rows[i][trend] as number).toFixed(1)}`,
        )
        .join('')
    : '';
  return (
    <g>
      {line && <path d={line} fill="none" stroke="#3a4260" strokeWidth={2} />}
      {chart.y.map((k, j) =>
        order.map((i) => {
          const r = rows[i];
          if (!drawn(r[k])) return null;
          const name = label ? formatValue(columns[label], r[label]) : '';
          const cy = y(r[k] as number);
          const rad = radius(r);
          return (
            <g key={`${k}${i}`}>
              <circle
                cx={x(i)}
                cy={cy}
                r={rad}
                fill={chart.group ? groups.ink(r) : INKS[j]}
                fillOpacity={big > 0 ? 0.6 : 0.8}
                stroke="#fff"
                strokeWidth={rad > 3 ? 1 : 0}
              >
                <title>
                  {[
                    name,
                    chart.group ? groups.of(r) : '',
                    `${xs.label}: ${formatValue(xs, r[chart.x])}`,
                    `${columns[k].label}: ${formatValue(columns[k], r[k])}`,
                    chart.size
                      ? `${columns[chart.size].label}: ${formatValue(columns[chart.size], r[chart.size])}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join('\n')}
                </title>
              </circle>
              {name && rows.length <= 20 && j === 0 && (
                <text x={x(i)} y={cy - rad - 5} textAnchor="middle">
                  {name.length > 16 ? `${name.slice(0, 15)}…` : name}
                </text>
              )}
            </g>
          );
        }),
      )}
    </g>
  );
}

/** Shares of a whole as one flat bar with a legend. */
export function Shares({
  parts,
  format = (v) => formatNumber(v),
}: {
  parts: { label: string; value: number }[];
  format?: (v: number) => string;
}) {
  let shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((t, p) => t + p.value, 0);
  if (!total) return null;
  if (shown.length > MORE_INKS.length) {
    const rest = shown.slice(MORE_INKS.length - 1);
    shown = [
      ...shown.slice(0, MORE_INKS.length - 1),
      { label: 'All others', value: rest.reduce((t, p) => t + p.value, 0) },
    ];
  }
  return (
    <div className="fx-shares">
      <div className="fx-bar" aria-hidden="true">
        {shown.map((p, i) => (
          <span key={i} style={{ flexGrow: p.value, background: MORE_INKS[i] }} />
        ))}
      </div>
      <ul>
        {shown.map((p, i) => (
          <li key={i}>
            <i style={{ background: MORE_INKS[i] }} />
            <span>{p.label}</span>
            <span className="fx-num">
              {format(p.value)}{' '}
              <span className="fx-muted">
                ({formatNumber((p.value / total) * 100, { decimals: 0 })}%)
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

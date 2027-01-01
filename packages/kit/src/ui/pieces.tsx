import { isValidElement, type ReactNode, useId, useState } from 'react';
import { DAY } from '../core/clock';
import type { Grid, Spec, Value, Values } from '../core/fields';
import {
  cellText,
  currencySign,
  formatNumber,
  formatValue,
  siParts,
  siScale,
} from '../core/format';
import type { AnyChart, Chart as ChartSpec, DragHandle, RefLine } from '../core/formula';
import { momentOf } from '../lib/clock';
import { FrameProvider, frameOf, Handle, inkOn, PALETTE, stepFor, useWidth } from './canvas';
import { Diagram } from './diagrams';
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
              {keys.map((k) => {
                const t = formatValue(columns[k], r[k]);
                return (
                  <td key={k} className={cls(k) ?? (t.length > 20 ? 'fx-long' : undefined)}>
                    {t}
                  </td>
                );
              })}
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

const INKS = PALETTE;
export const MORE_INKS = PALETTE;
const ink = (j: number) => INKS[j % INKS.length];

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
export const onInk = inkOn;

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
  if (!Number.isFinite(hi - lo)) return [lo, hi];
  if (lo === hi) hi = lo + 1;
  // A range within rounding error of nothing is widened so that ticks stay apart.
  const size = Math.max(Math.abs(lo), Math.abs(hi));
  if (hi - lo < size * 1e-10 || hi - lo < 1e-300) {
    const pad = size ? size * 1e-6 : 1;
    [lo, hi] = [lo - pad, hi + pad];
  }
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  if (!step || !Number.isFinite(step)) return [lo, hi];
  const start = Math.floor(lo / step + 1e-9) * step;
  const out: number[] = [];
  for (let i = 0; i < 12; i++) {
    const v = start + i * step;
    if (v >= hi + step - step * 1e-6) break;
    out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  }
  return out;
}

export function decades(lo: number, hi: number) {
  const a = Math.floor(Math.log10(lo) + 1e-9);
  const b = Math.max(a + 1, Math.ceil(Math.log10(hi) - 1e-9));
  const every = Math.ceil((b - a) / 5);
  const out: number[] = [];
  for (let e = a; e < b + every; e += every) out.push(Number(`1e${e}`));
  return out;
}

/** Ticks that fall inside fixed ends. */
function within(r: [number, number], log: boolean) {
  const all = log ? decades(r[0], r[1]) : ticks(r[0], r[1]);
  const eps = (r[1] - r[0]) * 1e-9;
  const inside = all.filter((t) => t >= r[0] - eps && t <= r[1] + eps);
  return inside.length >= 2 ? inside : [r[0], r[1]];
}

export function short(v: number, s: Spec) {
  const a = Math.abs(v);
  if (s.format === 'duration') {
    if (v === 0) return '0';
    const [d, u] = a >= DAY ? [DAY, 'd'] : a >= 3600 ? [3600, 'h'] : a >= 60 ? [60, 'm'] : [1, 's'];
    return `${formatNumber(Number((v / (d as number)).toPrecision(3)))}${u}`;
  }
  if (s.si && s.unit) {
    if (v === 0) return '0';
    const t = siScale(v, s.unit);
    const p = siParts(s.unit);
    const prefix = p ? t.unit.slice(0, t.unit.length - p.base.length - p.tail.length) : '';
    return `${formatNumber(Number(t.value.toPrecision(3)))}${prefix}`;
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

/** Labels for the values along one axis, with enough digits to tell different ones apart. */
export function marksOf(vs: number[], s: Spec): string[] {
  const brief = vs.map((t) => short(t, s));
  if (s.kind !== 'number' || new Set(brief).size === vs.length) return brief;
  const sorted = [...new Set(vs)].sort((a, b) => a - b);
  const apart = (ts: string[]) => new Set(ts).size === sorted.length;
  if (apart(brief)) return brief;
  let step = Infinity;
  for (let i = 1; i < sorted.length; i++) step = Math.min(step, sorted[i] - sorted[i - 1]);
  const size = Math.max(Math.abs(sorted[0]), Math.abs(sorted[sorted.length - 1]));
  const places = Math.max(0, 1 - Math.floor(Math.log10(step)));
  if (size < 1e15 && places <= 12) {
    const full = { ...s, unit: undefined, integer: false, si: false };
    // One place fewer will do when it loses nothing.
    const grain = 10 ** (1 - places);
    const exact = places > 0 && vs.every((t) => Math.abs(t / grain - Math.round(t / grain)) < 1e-6);
    const long = vs.map((t) => formatValue({ ...full, decimals: exact ? places - 1 : places }, t));
    if (apart(long)) return long;
  }
  if (s.format === 'duration' && size < 1e15) {
    const secs = vs.map((t) => `${formatNumber(t, { decimals: places + 2 })}s`);
    if (apart(secs)) return secs;
  }
  const digits = Math.min(16, Math.max(1, Math.ceil(Math.log10(size / step)) + 1));
  return vs.map((t) => t.toExponential(digits).replace('e+', 'e'));
}

interface ChartProps {
  chart: AnyChart;
  columns?: Record<string, Spec>;
  rows?: Row[];
  /** A grid to draw in place of `columns` and `rows`. */
  grid?: Grid;
  /** The grid's field, for units. */
  spec?: Spec;
  /** Values that reference lines name. Defaults to those of the run on show. */
  values?: Values;
}

const PLOTS = ['line', 'area', 'bar', 'scatter', 'band'];
const isPlot = (c: AnyChart): c is ChartSpec => PLOTS.includes(c.type);

/** A grid as a table and the chart that draws it. */
export function fromGrid(chart: ChartSpec, grid: Grid, spec?: Spec) {
  const cell: Spec = spec?.of ?? { kind: 'number', label: '' };
  const lead = grid.labels ? -1 : 0;
  const first: Value[] = grid.labels ?? grid.rows.map((r) => r[0]);
  const numeric = first.every((v) => typeof v === 'number');
  const columns: Record<string, Spec> = {
    x: {
      kind: numeric ? 'number' : 'text',
      label: lead < 0 ? '' : grid.columns[0],
      // Years read wrong with separators.
      ...(numeric &&
      first.every((v) => Number.isInteger(v) && (v as number) >= 1000 && (v as number) < 3000)
        ? { grouping: false }
        : {}),
    },
  };
  const used = grid.columns
    .map((_, j) => j)
    .filter((j) => j > lead && grid.rows.some((r) => typeof r[j] === 'number'));
  const kept = used.slice(0, INKS.length);
  for (const j of kept) columns[`c${j}`] = { ...cell, kind: 'number', label: grid.columns[j] };
  const rows = grid.rows.slice(0, 1000).map((r, i) => {
    const row: Row = { x: numeric ? first[i] : first[i] === null ? '' : String(first[i]) };
    for (const j of kept) row[`c${j}`] = typeof r[j] === 'number' ? r[j] : null;
    return row;
  });
  const drawn: ChartSpec = {
    ...chart,
    type: chart.type === 'scatter' && !numeric ? 'line' : chart.type,
    x: 'x',
    y: kept.map((j) => `c${j}`),
  };
  return { chart: drawn, columns, rows, left: used.length - kept.length };
}

/** Draws a declared chart of a table or a grid. */
export function Chart({ chart, columns = {}, rows = [], grid, spec, values }: ChartProps) {
  const around = useAround();
  const all = values ?? { ...around.inputs, ...around.outputs };
  const [box, width] = useWidth(1200);
  const p = { columns, rows, values: all, width };
  return (
    <div ref={box}>
      {chart.type === 'timeline' ? (
        <TimelineView chart={chart} {...p} />
      ) : chart.type === 'calendar' ? (
        <CalendarView chart={chart} columns={columns} rows={rows} width={width} />
      ) : isPlot(chart) ? (
        <Plot {...p} {...(grid ? fromGrid(chart, grid, spec) : { chart })} />
      ) : (
        <Diagram chart={chart as any} {...p} grid={grid} spec={spec} />
      )}
    </div>
  );
}

type Pt = [number, number];

/** An SVG path through points, breaking at gaps. */
function trace(pts: (Pt | null)[], stepped: boolean) {
  let d = '';
  let prev: Pt | null = null;
  for (const p of pts) {
    if (p) {
      if (prev && stepped) d += `L${p[0].toFixed(1)} ${prev[1].toFixed(1)}`;
      d += `${prev ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    }
    prev = p;
  }
  return d;
}

/** Dots for points with no neighbor, which a path alone would leave invisible. */
const lone = (pts: (Pt | null)[], color: string) =>
  pts.map((p, i) =>
    p && !pts[i - 1] && !pts[i + 1] ? (
      <circle key={i} cx={p[0]} cy={p[1]} r={3.5} fill={color} />
    ) : null,
  );
const corners = (pts: Pt[], stepped: boolean): Pt[] =>
  stepped ? pts.flatMap((p, i) => (i ? [[p[0], pts[i - 1][1]] as Pt, p] : [p])) : pts;

function Plot({
  chart: given,
  columns,
  rows,
  values,
  width: W,
  left: dropped = 0,
}: {
  chart: ChartSpec;
  columns: Record<string, Spec>;
  rows: Row[];
  values: Values;
  width: number;
  left?: number;
}) {
  const around = useAround();
  const clipId = useId();
  // Axes hold still while a handle is dragged.
  const [held, hold] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  if (!rows.length || !given.y) return null;
  // A series with no values in this run is left out.
  const some = given.y.filter((k) => rows.some((r) => typeof r[k] === 'number'));
  const chart = some.length && some.length < given.y.length ? { ...given, y: some } : given;
  const dots = chart.type === 'scatter';
  const bars = chart.type === 'bar';
  const stepped = chart.curve === 'step';
  const handles = (chart.handles ?? []).filter(
    (h) =>
      around.update && [h.rows, ...(h.rows ? [] : [h.x, h.y])].every((k) => !k || around.form?.[k]),
  );
  const H = (W < 420 ? 200 : 240) + (dots || handles.length ? 60 : 0);
  const bands = chart.bands ?? [];
  const points = chart.points ?? [];
  const series = [...chart.y, ...bands.flat(), ...(chart.trend ? [chart.trend] : []), ...points];
  const num = (r: Row, k: string) => (typeof r[k] === 'number' ? (r[k] as number) : 0);
  // Where each stacked value starts and ends, with falls piled below zero.
  const pile = chart.stacked
    ? rows.map((r) => {
        let [up, down] = [0, 0];
        return chart.y.map((k): [number, number] => {
          const v = num(r, k);
          if (v < 0) {
            down += v;
            return [down - v, down];
          }
          up += v;
          return [up - v, up];
        });
      })
    : null;
  const data = pile
    ? pile.flatMap((p) => p.map(([, b]) => b))
    : rows
        .flatMap((r) => series.map((k) => r[k]))
        .filter((v): v is number => typeof v === 'number');
  if (!data.length || !series.length) return null;
  const rules = linesOf(chart.lines, values);
  // Handles stay in view even when they sit beyond the data.
  const reach = (axis: 'x' | 'y') =>
    handles.flatMap((h) => {
      const k = h[axis];
      const src = h.rows ? values[h.rows] : [values];
      return k && Array.isArray(src)
        ? (src as Row[])
            .slice(0, 40)
            .flatMap((r) => (Number.isFinite(r[k]) ? [r[k] as number] : []))
        : [];
    });
  // Room past the outermost handles, so they can be dragged further.
  const spare = (axis: 'x' | 'y', seen: number[]) => {
    const mine = handles.filter((h) => h[axis] && (axis === 'y' || h.y));
    const vs = reach(axis);
    if (!mine.length || !vs.length) return [];
    const specs = mine.map((h) =>
      h.rows ? around.form![h.rows].columns![h[axis]!] : around.form![h[axis]!],
    );
    const every = [...seen, ...vs].filter(Number.isFinite);
    const [lo, hi] = [Math.min(...every), Math.max(...every)];
    const gap = (hi - lo || Math.abs(hi) || 1) * 0.15;
    const top = Math.max(...vs);
    const bottom = Math.min(...vs);
    const up = Math.max(top, Math.min(top + gap, Math.max(...specs.map((s) => s.max ?? Infinity))));
    const down = Math.min(
      bottom,
      Math.max(bottom - gap, Math.min(...specs.map((s) => s.min ?? -Infinity))),
    );
    // An axis that starts at zero keeps starting there.
    const anchored = axis === 'y' && lo >= 0 && chart.scale !== 'fit' && !dots;
    return [up, anchored ? Math.max(0, down) : down];
  };
  const base = [...data, ...rules.filter((l) => l.across).map((l) => l.v)];
  const all = [...base, ...reach('y'), ...(chart.scale === 'log' ? [] : spare('y', base))];
  const log = chart.scale === 'log' && all.some((v) => v > 0);
  const vals = log ? all.filter((v) => v > 0) : all;
  const [min, max] = [Math.min(...vals), Math.max(...vals)];
  const fixedY = chart.yRange && (!log || chart.yRange[0] > 0) ? chart.yRange : held?.y;
  const ys = fixedY
    ? within(fixedY, log)
    : log
      ? decades(min, max)
      : chart.scale === 'fit' || (dots && !chart.scale)
        ? ticks(min, max)
        : ticks(
            Math.min(0, min),
            Math.max(max, bars || pile || chart.type === 'area' ? 0 : -Infinity),
          );
  const ends: [number, number] = fixedY ?? [ys[0], ys[ys.length - 1]];
  const first = columns[series[0]];
  const marks = marksOf(ys, first);
  const L = Math.max(40, Math.min(96, 14 + 7 * Math.max(...marks.map((m) => m.length))));
  const [R, T, B] = [dots ? 20 : 12, dots && chart.label ? 24 : 10, 26];
  const at = log ? Math.log10 : (v: number) => v;
  const [lo, hi] = [at(ends[0]), at(ends[1])];
  const y = (v: number) => T + (1 - (at(v) - lo) / (hi - lo)) * (H - T - B);
  const drawn = (v: Value) => typeof v === 'number' && (!log || v > 0);
  const xs = columns[chart.x];
  const upright = rules.filter((l) => !l.across);
  // Dates and times keep their true spacing once a line has to sit among them.
  const timed = upright.length > 0 && xs.kind !== 'number';
  const pos = (i: number) => (timed ? place(rows[i][chart.x]) : rows[i][chart.x]) as number;
  const split = chart.type === 'line' && chart.group ? groupsOf(columns, rows, chart.group) : null;
  const numeric =
    !bars &&
    (xs.kind === 'number' || timed) &&
    (rows.length > 1 || dots || !!chart.xRange || handles.length > 0);
  const xlog = chart.xScale === 'log' && numeric && rows.some((_, i) => pos(i) > 0);
  const along = xlog ? (v: number) => Math.log10(Math.max(v, 1e-300)) : (v: number) => v;
  let [x0, x1] = [pos(0), pos(rows.length - 1)];
  let xt: number[] = [];
  const fixedX = numeric ? (chart.xRange ?? held?.x) : undefined;
  if (fixedX) {
    xt = within(fixedX, xlog);
    [x0, x1] = fixedX;
  } else if (numeric && (dots || xlog || upright.length || split || handles.length)) {
    const along0 = [...rows.map((_, i) => pos(i)), ...upright.map((l) => l.v)];
    const seen = [...along0, ...reach('x'), ...(xlog ? [] : spare('x', along0))].filter(
      (v) => typeof v === 'number' && (!xlog || v > 0),
    );
    const [a, b] = [Math.min(...seen), Math.max(...seen)];
    if (dots || xlog || split || (handles.length && a === b)) {
      xt = xlog ? decades(a, b) : ticks(a, b);
      [x0, x1] = [xt[0], xt[xt.length - 1]];
    } else [x0, x1] = x1 < x0 ? [b, a] : [a, b];
  }
  const band = (W - L - R) / rows.length;
  const px = (v: number) => L + ((along(v) - along(x0)) / (along(x1) - along(x0))) * (W - L - R);
  const x = (i: number) =>
    bars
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
    const most = bars ? Math.max(clip, 10) : 12;
    return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t;
  };
  const xmarks = marksOf(xt, xs);
  // Long labels along the bottom are thinned so they don't run together.
  const xevery = Math.max(
    1,
    Math.ceil(
      (7 * Math.max(0, ...xmarks.map((t) => t.length)) + 4) /
        (Math.abs(px(xt[1]) - px(xt[0])) || Infinity),
    ),
  );
  let labels = xt.length ? [] : rows.map((r) => label(r[chart.x]));
  const anchor = (i: number) => {
    if (bars) return 'middle';
    const half = 3.5 * labels[i].length;
    return x(i) - half < L - 8 ? 'start' : x(i) + half > W ? 'end' : 'middle';
  };
  // Unevenly spaced points can still crowd, so a label that would overlap is left out.
  const spread = (among?: Set<number>) => {
    const span = 7 * Math.max(...labels.map((t) => t.length)) + 10;
    const every = Math.max(1, Math.ceil(span / ((W - L - R) / Math.max(1, rows.length))));
    let edge = -Infinity;
    return labels.map((t, i) => {
      if (i % every || (among && !among.has(i))) return false;
      if (numeric && x1 < x0) return true;
      const w = 7 * t.length;
      const a = anchor(i);
      const left = a === 'start' ? x(i) : a === 'end' ? x(i) - w : x(i) - w / 2;
      if (left < edge) return false;
      edge = left + w + 6;
      return true;
    });
  };
  let placed = spread();
  if (xs.kind === 'number' && labels.length) {
    const seen = labels.flatMap((_, i) => (placed[i] ? [i] : []));
    const longer = marksOf(
      seen.map((i) => rows[i][chart.x] as number),
      xs,
    );
    if (longer.some((t, n) => t !== labels[seen[n]])) {
      labels = labels.map(() => '');
      seen.forEach((i, n) => {
        labels[i] = longer[n];
      });
      placed = spread(new Set(seen));
    }
  }
  const ruled = (top: boolean) =>
    rules.map((l, i) =>
      (l.across ? drawn(l.v) : numeric && x1 !== x0 && (!xlog || l.v > 0)) &&
      (!fixedY || !l.across || (l.v >= ends[0] && l.v <= ends[1])) ? (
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
  const order = rows.map((_, i) => i);
  const path = (k: string, idx = order) =>
    idx.map((i): Pt | null => (drawn(rows[i][k]) ? [x(i), y(rows[i][k] as number)] : null));
  const line = (k: string) => trace(path(k), stepped);
  const clipped = !!(chart.xRange || chart.yRange || held);
  const stroke = (k: string, j: number, color: string, pts: (Pt | null)[]) => (
    <g key={k}>
      <path
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={j === 3 || j > 7 ? '4 3' : undefined}
        d={trace(pts, stepped)}
      />
      {lone(pts, color)}
    </g>
  );
  const body = (
    <>
      {chart.type === 'line' && chart.y.length === 1 && !split && !log && lo === 0 && (
        <path
          fill={INKS[0]}
          fillOpacity={0.1}
          d={
            rows.every((r) => drawn(r[chart.y[0]]))
              ? `M${x(0)} ${y(0)}${line(chart.y[0]).replace('M', 'L')}L${x(rows.length - 1)} ${y(0)}Z`
              : ''
          }
        />
      )}
      {chart.type === 'area' &&
        chart.y.map((k, j) => {
          const ok = order.filter((i) => pile || drawn(rows[i][k]));
          if (!ok.length) return null;
          const edgeOf = (i: number): [number, number] =>
            pile ? pile[i][j] : [0, num(rows[i], k)];
          const top = ok.map((i): [number, number] => [x(i), y(edgeOf(i)[1])]);
          const under = ok.map((i): [number, number] => [x(i), y(edgeOf(i)[0])]);
          return (
            <g key={k}>
              <path
                fill={ink(j)}
                fillOpacity={pile ? 0.55 : 0.22}
                d={`${trace([...corners(top, stepped), ...corners(under, stepped).reverse()], false)}Z`}
              />
              <path fill="none" stroke={ink(j)} strokeWidth={2} d={trace(top, stepped)} />
              {lone(top, ink(j))}
            </g>
          );
        })}
      {bands.map(([a, b], j) => {
        const ok = order.filter((i) => drawn(rows[i][a]) && drawn(rows[i][b]));
        const pt = (i: number, k: string): [number, number] => [x(i), y(rows[i][k] as number)];
        return (
          <path
            key={j}
            fill={INKS[0]}
            fillOpacity={0.16}
            d={
              ok.length
                ? `${trace(
                    [
                      ...corners(
                        ok.map((i) => pt(i, b)),
                        stepped,
                      ),
                      ...corners(
                        ok.map((i) => pt(i, a)),
                        stepped,
                      ).reverse(),
                    ],
                    false,
                  )}Z`
                : ''
            }
          />
        );
      })}
      {ruled(false)}
      {dots && <Dots chart={chart} columns={columns} rows={rows} x={x} y={y} drawn={drawn} />}
      {split?.names.map((g, j) =>
        stroke(
          g,
          j,
          ink(j),
          path(
            chart.y[0],
            order.filter((i) => split.of(rows[i]) === g),
          ),
        ),
      )}
      {!dots &&
        !split &&
        chart.type !== 'area' &&
        chart.y.map((k, j) =>
          bars ? (
            <g key={k} fill={ink(j)}>
              {rows.map((r, i) => {
                const v = r[k];
                if (typeof v !== 'number') return null;
                const n = pile ? 1 : chart.y.length;
                const w = Math.min(48, (band * 0.72) / n);
                const left = x(i) - (w * n) / 2 + (pile ? 0 : j) * w;
                const [a, b] = pile ? pile[i][j] : [0, v];
                return (
                  <rect
                    key={i}
                    x={left}
                    width={Math.max(1, w - (n > 1 ? 1 : 0))}
                    y={Math.min(y(a), y(b))}
                    height={Math.max(0.5, Math.abs(y(b) - y(a)))}
                    rx={pile ? 0 : Math.min(3, w / 4)}
                    stroke={pile ? '#fff' : undefined}
                    strokeWidth={pile ? 0.75 : undefined}
                  >
                    <title>{`${formatValue(xs, r[chart.x])}: ${formatValue(columns[k], v)}`}</title>
                  </rect>
                );
              })}
            </g>
          ) : (
            stroke(k, j, ink(j), path(k))
          ),
        )}
      {points.map((k, j) => (
        <g key={k} fill={ink(chart.y.length + j)} fillOpacity={0.85} stroke="#fff">
          {rows.map((r, i) =>
            drawn(r[k]) ? (
              <circle key={i} cx={x(i)} cy={y(r[k] as number)} r={rows.length > 150 ? 3 : 4.5}>
                <title>{`${formatValue(xs, r[chart.x])}: ${formatValue(columns[k], r[k])}`}</title>
              </circle>
            ) : null,
          )}
        </g>
      ))}
    </>
  );

  /** The value of the first line at a position along the bottom. */
  const follow = (v: number) => {
    const k = series[0];
    const ok = order.filter((i) => drawn(rows[i][k])).sort((a, b) => pos(a) - pos(b));
    if (!ok.length) return ends[0];
    const n = ok.findIndex((i) => pos(i) >= v);
    if (n <= 0) return num(rows[ok[n < 0 ? ok.length - 1 : 0]], k);
    const [a, b] = [ok[n - 1], ok[n]];
    const t = (v - pos(a)) / (pos(b) - pos(a) || 1);
    return stepped ? num(rows[a], k) : num(rows[a], k) + t * (num(rows[b], k) - num(rows[a], k));
  };
  const live = around.live ?? {};
  const xr: [number, number] = [Math.min(x0, x1), Math.max(x0, x1)];
  const knobs =
    handles.length && numeric && x1 !== x0
      ? handles.flatMap((h: DragHandle, n) => {
          const table = h.rows ? around.form![h.rows] : undefined;
          const specs = table ? table.columns! : around.form!;
          const list = (
            table ? (Array.isArray(live[h.rows!]) ? live[h.rows!] : []) : [live]
          ) as Row[];
          return list.slice(0, 40).flatMap((r, i) => {
            const [sx, sy] = [h.x ? specs[h.x] : undefined, h.y ? specs[h.y] : undefined];
            const val = (k?: string) => (k && Number.isFinite(r[k]) ? (r[k] as number) : undefined);
            const [a, b] = [val(h.x), val(h.y)];
            if ((h.x && a === undefined) || (h.y && b === undefined)) return [];
            const fixed =
              typeof h.at === 'number'
                ? h.at
                : h.at
                  ? table
                    ? rows[i]?.[h.at]
                    : values[h.at]
                  : undefined;
            const other = typeof fixed === 'number' ? fixed : undefined;
            const vx =
              a ?? other ?? xr[0] + (xr[1] - xr[0]) * (table ? (i + 0.5) / list.length : 0.5);
            const vy = b ?? other ?? follow(vx);
            const range = (e: [number, number], s?: Spec): [number, number] => [
              Math.max(e[0], s?.min ?? -Infinity),
              Math.min(e[1], s?.max ?? Infinity),
            ];
            const step = (e: [number, number], v: number, lg: boolean, s?: Spec) =>
              h.step ?? stepFor(lg ? Math.abs(v) * 10 : e[1] - e[0], s);
            const name = h.label ?? [sx?.label, sy?.label].filter(Boolean).join(' and ');
            return [
              <Handle
                key={`${n}.${i}`}
                x={vx}
                y={vy}
                axis={h.x && h.y ? 'both' : h.x ? 'x' : 'y'}
                label={h.label && !table ? name : `Move ${table ? `${name}, row ${i + 1}` : name}`}
                text={[sx && formatValue(sx, a), sy && formatValue(sy, b)]
                  .filter(Boolean)
                  .join(', ')}
                xRange={range(xr, sx)}
                yRange={range(ends, sy)}
                step={[step(xr, vx, xlog, sx), step(ends, vy, log, sy)]}
                onDrag={(on) => hold(on ? { x: [x0, x1], y: ends } : null)}
                onMove={(na, nb) => {
                  const c: Row = {};
                  if (h.x) c[h.x] = na;
                  if (h.y) c[h.y] = nb;
                  around.update!(
                    table
                      ? { [h.rows!]: list.map((o, m) => (m === i ? { ...o, ...c } : o)) as Value }
                      : c,
                  );
                }}
              />,
            ];
          });
        })
      : [];
  const frame = frameOf(
    W,
    H,
    [L, T, W - R, H - B],
    px,
    y,
    (p) => {
      const v = along(x0) + ((p - L) / (W - L - R)) * (along(x1) - along(x0));
      return xlog ? 10 ** v : v;
    },
    (p) => {
      const v = lo + (1 - (p - T) / (H - T - B)) * (hi - lo);
      return log ? 10 ** v : v;
    },
  );
  const unit = (s: Spec) => {
    if (!s.unit || s.format === 'duration') return '';
    const p = s.si ? siParts(s.unit) : null;
    return ` (${p ? p.base + p.tail : s.unit})`;
  };
  return (
    <figure className="fx-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role={knobs.length ? 'group' : 'img'}
        aria-label={
          chart.title ??
          `${(chart.y.length ? chart.y : series).map((k) => columns[k].label).join(', ')}${xs.label ? ` by ${xs.label}` : ''}`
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
            {i % xevery === 0 && (
              <text
                x={px(t)}
                y={H - 8}
                textAnchor={
                  i === xt.length - 1 && (!fixedX || px(t) > W - R - 16) ? 'end' : 'middle'
                }
              >
                {xmarks[i]}
              </text>
            )}
          </g>
        ))}
        {labels.map((t, i) =>
          placed[i] ? (
            <text key={i} x={x(i)} y={H - 8} textAnchor={anchor(i)}>
              {t}
            </text>
          ) : null,
        )}
        {clipped ? (
          <g clipPath={`url(#${clipId})`}>
            <clipPath id={clipId}>
              <rect x={L - 6} y={T - 6} width={W - L - R + 12} height={H - T - B + 12} />
            </clipPath>
            {body}
          </g>
        ) : (
          body
        )}
        {ruled(true)}
        {knobs.length > 0 && <FrameProvider value={frame}>{knobs}</FrameProvider>}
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
          [...chart.y, ...points].map((k, j) => (
            <span key={k}>
              <i
                style={{
                  background: ink(j),
                  borderRadius: j >= chart.y.length ? '50%' : undefined,
                }}
              />
              {columns[k].label}
              {unit(columns[k])}
            </span>
          ))}
        {dropped > 0 && <span>{dropped} more not shown</span>}
        {xs.label && (
          <span className="fx-axis">
            {xs.label}
            {unit(xs)}
          </span>
        )}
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
  const { trend, label } = chart;
  const order = rows.map((_, i) => i).filter(ok);
  // Rows that only carry the trend line take no room among the points.
  const count = order.filter((i) => chart.y.some((k) => drawn(rows[i][k]))).length;
  const base = count > 300 ? 2.5 : count > 80 ? 3.5 : 5;
  const radius = (r: Row) => (big > 0 ? 3 + 13 * Math.sqrt(size(r) / big) : base);
  const named = (r: Row) =>
    label && r[label] !== null && r[label] !== undefined
      ? formatValue(columns[label], r[label])
      : '';
  const names = label
    ? order.filter((i) => drawn(rows[i][chart.y[0]]) && named(rows[i])).length
    : 0;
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
          const name = named(r);
          const cy = y(r[k] as number);
          const rad = radius(r);
          return (
            <g key={`${k}${i}`}>
              <circle
                cx={x(i)}
                cy={cy}
                r={rad}
                fill={chart.group ? groups.ink(r) : ink(j)}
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
              {name && names <= 20 && j === 0 && (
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

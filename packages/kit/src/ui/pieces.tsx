import { isValidElement, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import type { Spec, Value } from '../core/fields';
import { formatNumber, formatValue } from '../core/format';
import type { Chart as ChartSpec } from '../core/formula';

type Row = Record<string, Value>;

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

const INKS = ['#2340c8', '#e0662a', '#1f8a70', '#8a8fa3'];
const MORE_INKS = [...INKS, '#f0b400', '#8c4fc4', '#8fa2ee', '#f2a98a'];

function ticks(lo: number, hi: number) {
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

function short(v: number, s: Spec) {
  const a = Math.abs(v);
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
  return s.format === 'money' ? `${sign}$${n}` : s.format === 'percent' ? `${sign}${n}%` : sign + n;
}

/** A line or bar chart of a table. */
export function Chart(props: { chart: ChartSpec; columns: Record<string, Spec>; rows: Row[] }) {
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
      <Plot {...props} width={width} />
    </div>
  );
}

function Plot({
  chart,
  columns,
  rows,
  width: W,
}: {
  chart: ChartSpec;
  columns: Record<string, Spec>;
  rows: Row[];
  width: number;
}) {
  if (!rows.length) return null;
  const H = W < 420 ? 200 : 240;
  const all = rows
    .flatMap((r) => chart.y.map((k) => r[k]))
    .filter((v): v is number => typeof v === 'number');
  if (!all.length) return null;
  const log = chart.scale === 'log' && all.some((v) => v > 0);
  const vals = log ? all.filter((v) => v > 0) : all;
  const [min, max] = [Math.min(...vals), Math.max(...vals)];
  const ys = log
    ? decades(min, max)
    : chart.scale === 'fit'
      ? ticks(min, max)
      : ticks(Math.min(0, min), Math.max(max, chart.type === 'bar' ? 0 : -Infinity));
  const first = columns[chart.y[0]];
  let marks = ys.map((t) => short(t, first));
  // A narrow range far from zero needs more digits than short labels keep.
  if (new Set(marks).size < marks.length) {
    const step = Math.abs(ys[1] - ys[0]);
    const decimals = Math.max(0, Math.min(12, 1 - Math.floor(Math.log10(step))));
    marks = ys.map((t) => formatValue({ ...first, unit: undefined, integer: false, decimals }, t));
  }
  const L = Math.max(40, Math.min(96, 14 + 7 * Math.max(...marks.map((m) => m.length))));
  const [R, T, B] = [12, 10, 26];
  const at = log ? Math.log10 : (v: number) => v;
  const [lo, hi] = [at(ys[0]), at(ys[ys.length - 1])];
  const y = (v: number) => T + (1 - (at(v) - lo) / (hi - lo)) * (H - T - B);
  const drawn = (v: Value) => typeof v === 'number' && (!log || v > 0);
  const xs = columns[chart.x];
  const numeric = chart.type === 'line' && xs.kind === 'number' && rows.length > 1;
  const x0 = rows[0][chart.x] as number;
  const x1 = rows[rows.length - 1][chart.x] as number;
  const band = (W - L - R) / rows.length;
  const x = (i: number) =>
    chart.type === 'bar'
      ? L + band * (i + 0.5)
      : numeric && x1 !== x0
        ? L + (((rows[i][chart.x] as number) - x0) / (x1 - x0)) * (W - L - R)
        : L + (rows.length === 1 ? 0.5 : i / (rows.length - 1)) * (W - L - R);
  const clip = Math.max(6, Math.min(16, Math.floor(band / 7)));
  const label = (v: Value) => {
    if (xs.kind === 'number') return short(v as number, xs);
    const t = formatValue(xs, v);
    const most = chart.type === 'bar' ? Math.max(clip, 10) : 12;
    return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t;
  };
  const labels = rows.map((r) => label(r[chart.x]));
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
  return (
    <figure className="fx-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          chart.title ?? `${chart.y.map((k) => columns[k].label).join(', ')} by ${xs.label}`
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
        {chart.y.map((k, j) =>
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
      </svg>
      <figcaption>
        {chart.y.map((k, j) => (
          <span key={k}>
            <i style={{ background: INKS[j] }} />
            {columns[k].label}
            {columns[k].unit ? ` (${columns[k].unit})` : ''}
          </span>
        ))}
        <span className="fx-axis">
          {xs.label}
          {xs.unit ? ` (${xs.unit})` : ''}
        </span>
      </figcaption>
    </figure>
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

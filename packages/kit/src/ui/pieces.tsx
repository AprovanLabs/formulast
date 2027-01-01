import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import type { Spec, Value } from '../core/fields';
import { formatNumber, formatValue } from '../core/format';
import type { Chart as ChartSpec } from '../core/formula';

type Row = Record<string, Value>;

/** The headline result. */
export function Headline({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="fx-headline">
      <div className="fx-label">{label}</div>
      <div className="fx-big">{value}</div>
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
      {items.map((i) => (
        <div key={i.label}>
          <dt title={i.help}>{i.label}</dt>
          <dd>{i.value}</dd>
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
  const keys = Object.keys(columns);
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

const INKS = ['#18181b', '#2563a8', '#b4532a', '#8a8a93'];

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

function short(v: number, s: Spec) {
  const a = Math.abs(v);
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
  const n = formatNumber(Number((a / (d as number)).toPrecision(3))) + u;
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
  const [L, R, T, B] = [56, 12, 10, 26];
  const vals = rows
    .flatMap((r) => chart.y.map((k) => r[k]))
    .filter((v): v is number => typeof v === 'number');
  if (!vals.length) return null;
  const ys = ticks(Math.min(0, ...vals), Math.max(...vals, chart.type === 'bar' ? 0 : -Infinity));
  const [lo, hi] = [ys[0], ys[ys.length - 1]];
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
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
  const every = Math.ceil(rows.length / Math.max(3, Math.floor(W / 90)));
  const label = (v: Value) =>
    xs.kind === 'number'
      ? xs.integer || (Number.isInteger(v) && Math.abs(v as number) < 10000)
        ? String(v)
        : short(v as number, xs)
      : formatValue(xs, v).slice(0, 12);
  const first = columns[chart.y[0]];
  return (
    <figure className="fx-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          chart.title ?? `${chart.y.map((k) => columns[k].label).join(', ')} by ${xs.label}`
        }
      >
        {ys.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#a1a1aa' : '#ececee'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">
              {short(t, first)}
            </text>
          </g>
        ))}
        {rows.map((r, i) =>
          i % every === 0 ? (
            <text
              key={i}
              x={x(i)}
              y={H - 8}
              textAnchor={chart.type === 'line' && i === 0 ? 'start' : 'middle'}
            >
              {label(r[chart.x])}
            </text>
          ) : null,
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
              strokeWidth={2}
              strokeLinejoin="round"
              strokeDasharray={j === 3 ? '4 3' : undefined}
              d={rows
                .map((r, i) =>
                  typeof r[k] === 'number'
                    ? `${i && typeof rows[i - 1][k] === 'number' ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[k] as number).toFixed(1)}`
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
  const shown = parts.filter((p) => p.value > 0);
  const total = shown.reduce((t, p) => t + p.value, 0);
  if (!total) return null;
  return (
    <div className="fx-shares">
      <div className="fx-bar" aria-hidden="true">
        {shown.map((p, i) => (
          <span key={p.label} style={{ flexGrow: p.value, background: INKS[i % 4] }} />
        ))}
      </div>
      <ul>
        {shown.map((p, i) => (
          <li key={p.label}>
            <i style={{ background: INKS[i % 4] }} />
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

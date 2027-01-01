import { formatNumber, formatValue } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';
import { show } from './num';

/** Headline, a picture, then the remaining results that are present. */
export function Layout({
  spec,
  outputs,
  hide = [],
  note,
  head: custom,
  children,
  after,
}: Pick<ViewProps, 'spec' | 'outputs'> & {
  hide?: string[];
  note?: ReactNode;
  head?: ReactNode;
  children?: ReactNode;
  after?: ReactNode;
}) {
  const [head, ...keys] = Object.keys(spec.outputs);
  const text = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  const shown = keys.filter((k) => !hide.includes(k) && outputs[k] !== null);
  return (
    <>
      {custom ?? (
        <Headline
          label={spec.outputs[head].label}
          value={
            <span data-output={head} data-long={text(head).length > 18 || undefined}>
              {text(head)}
            </span>
          }
          note={note}
        />
      )}
      {children}
      <Figures
        items={shown
          .filter((k) => spec.outputs[k].kind !== 'table')
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{text(k)}</span>,
          }))}
      />
      {shown
        .filter((k) => spec.outputs[k].kind === 'table' && outputs[k].length)
        .map((k) => (
          <Section key={k} title={spec.outputs[k].label}>
            <Table columns={spec.outputs[k].columns!} rows={outputs[k]} />
          </Section>
        ))}
      {after}
    </>
  );
}

const short = (v: number) => formatNumber(Number(v.toPrecision(3)));

/** Plots y = f(x) over [x0, x1] and marks roots on the x axis. */
export function Curve({
  fn,
  x0,
  x1,
  roots,
}: {
  fn: (x: number) => number;
  x0: number;
  x1: number;
  roots: number[];
}) {
  const [L, R, T, B] = [16, 424, 12, 208];
  const pts = Array.from({ length: 121 }, (_, i) => {
    const x = x0 + ((x1 - x0) * i) / 120;
    return [x, fn(x)];
  });
  const ys = pts.map((p) => p[1]);
  const y0 = Math.min(0, ...ys);
  const y1 = Math.max(0, ...ys);
  const X = (x: number) => L + ((x - x0) / (x1 - x0)) * (R - L);
  const Y = (y: number) => B - ((y - y0) / (y1 - y0 || 1)) * (B - T);
  return (
    <figure className="fx-chart">
      <svg
        viewBox="0 0 440 236"
        role="img"
        aria-label={`Graph of the polynomial from x = ${short(x0)} to ${short(x1)}, with real roots marked`}
      >
        <line x1={L} x2={R} y1={Y(0)} y2={Y(0)} stroke="#a1a1aa" />
        {x0 < 0 && x1 > 0 && <line x1={X(0)} x2={X(0)} y1={T} y2={B} stroke="#d4d4d8" />}
        <path
          d={pts
            .map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`)
            .join('')}
          fill="none"
          stroke="#18181b"
          strokeWidth={2}
        />
        {roots.map((r, i) => (
          <circle key={i} cx={X(r)} cy={Y(0)} r={4.5} fill="#2563a8">
            <title>{`x = ${formatNumber(r)}`}</title>
          </circle>
        ))}
        <text x={L} y={228}>
          x = {short(x0)}
        </text>
        <text x={R} y={228} textAnchor="end">
          x = {short(x1)}
        </text>
      </svg>
    </figure>
  );
}

/** A matrix written one row per line, drawn between brackets. */
export function Grid({ text, name, small }: { text: string; name: string; small?: boolean }) {
  const rows = text.split('\n').map((r) => r.trim().split(/\s+/));
  const cols = rows[0].length;
  const chars = rows[0].reduce((n, _, j) => n + Math.max(...rows.map((r) => r[j].length)), 0);
  const tight = small || chars + 2 * cols > 32;
  // Shorten long entries in wide matrices so they fit a phone; the title keeps every digit.
  const cell = (v: string) => (chars > 36 && v.length > 8 ? show(Number(v), 5) : v);
  return (
    <div className="fx-scroll">
      <table
        data-output={name}
        style={{
          borderCollapse: 'separate',
          borderSpacing: 0,
          borderLeft: '2px solid #18181b',
          borderRight: '2px solid #18181b',
          fontVariantNumeric: 'tabular-nums',
          fontSize: tight ? 13 : 17,
        }}
      >
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td
                  key={j}
                  title={cell(v)}
                  style={{
                    padding: tight ? '3px 6px' : '6px 10px',
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {cell(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

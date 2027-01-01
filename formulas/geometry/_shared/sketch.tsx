import { formatValue } from 'formulast';
import { Figures, Results, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export type Pt = [number, number];
export const INK = 'var(--ink)';
export const MUTED = 'var(--muted)';
export const EDGE = 'var(--edge)';
export const ACCENT = 'var(--brand, var(--ink))';
export const W = 400;
export const H = 280;

export const brief = (v: number) => String(Number(v.toPrecision(4)));
export const at = (p: Pt) => `(${brief(p[0])}, ${brief(p[1])})`;

/** The leading result, a drawing, then every other result. */
export function Framed({
  spec,
  outputs,
  inputs,
  head,
  hide = [],
  fold = [],
  children,
}: Pick<ViewProps, 'spec' | 'outputs' | 'inputs'> & {
  head: string;
  hide?: string[];
  fold?: string[];
  children: ReactNode;
}) {
  const rest = Object.keys(spec.outputs).filter(
    (k) =>
      k !== head &&
      !hide.includes(k) &&
      outputs[k] !== null &&
      outputs[k] !== undefined &&
      !(Array.isArray(outputs[k]) && !outputs[k].length),
  );
  const top = {
    ...spec,
    headline: undefined,
    chart: undefined,
    outputs: { [head]: spec.outputs[head] },
  };
  return (
    <>
      <Results spec={top} outputs={outputs} inputs={inputs} />
      {children}
      <Figures
        items={rest
          .filter((k) => spec.outputs[k].kind !== 'table')
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
          }))}
      />
      {rest
        .filter((k) => spec.outputs[k].kind === 'table')
        .map((k) =>
          fold.includes(k) ? (
            <details key={k} className="fx-more">
              <summary>Show {spec.outputs[k].label.toLowerCase()}</summary>
              <Table columns={spec.outputs[k].columns!} rows={outputs[k]} />
            </details>
          ) : (
            <Section key={k} title={spec.outputs[k].label}>
              <Table columns={spec.outputs[k].columns!} rows={outputs[k]} />
            </Section>
          ),
        )}
    </>
  );
}

export function Sketch({
  label,
  legend,
  children,
}: {
  label: string;
  legend?: { text: string; color: string; dashed?: boolean }[];
  children: ReactNode;
}) {
  return (
    <figure className="fx-chart" style={{ margin: '16px 0' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        style={{
          maxWidth: 480,
          margin: '0 auto',
          overflow: 'hidden',
          border: `1px solid var(--line)`,
        }}
      >
        {children}
      </svg>
      {legend && (
        <figcaption>
          {legend.map((l) => (
            <span key={l.text}>
              <svg
                width="18"
                height="10"
                viewBox="0 0 18 10"
                style={{ width: 18 }}
                aria-hidden="true"
              >
                <line
                  x1="0"
                  y1="5"
                  x2="18"
                  y2="5"
                  style={{ stroke: l.color }}
                  strokeWidth="2"
                  strokeDasharray={l.dashed ? '4 3' : undefined}
                />
              </svg>
              {l.text}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

/** Equal-scale mapping from world coordinates into the sketch. */
export function frame(pts: Pt[], pad = 40) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const w = x1 - x0;
  const h = y1 - y0;
  let k = Math.min(w > 0 ? (W - 2 * pad) / w : Infinity, h > 0 ? (H - 2 * pad) / h : Infinity);
  if (!Number.isFinite(k)) k = 20;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const map = ([x, y]: Pt): Pt => [W / 2 + (x - cx) * k, H / 2 - (y - cy) * k];
  return { map, k };
}

export function Axes({ map }: { map: (p: Pt) => Pt }) {
  const [x, y] = map([0, 0]);
  return (
    <g style={{ stroke: EDGE }} strokeWidth={1}>
      {y > 0 && y < H && <line x1={0} y1={y} x2={W} y2={y} />}
      {x > 0 && x < W && <line x1={x} y1={0} x2={x} y2={H} />}
    </g>
  );
}

export function Seg({
  a,
  b,
  color = INK,
  width = 1.5,
  dashed,
}: {
  a: Pt;
  b: Pt;
  color?: string;
  width?: number;
  dashed?: boolean;
}) {
  return (
    <line
      x1={a[0]}
      y1={a[1]}
      x2={b[0]}
      y2={b[1]}
      style={{ stroke: color }}
      strokeWidth={width}
      strokeDasharray={dashed ? '5 4' : undefined}
    />
  );
}

/** A line through a screen point in a screen direction, spanning the sketch. */
export function Through({
  p,
  d,
  color = INK,
  width = 1.5,
  dashed,
}: {
  p: Pt;
  d: Pt;
  color?: string;
  width?: number;
  dashed?: boolean;
}) {
  const l = Math.hypot(d[0], d[1]) || 1;
  const u: Pt = [d[0] / l, d[1] / l];
  const t = (W / 2 - p[0]) * u[0] + (H / 2 - p[1]) * u[1];
  const c: Pt = [p[0] + u[0] * t, p[1] + u[1] * t];
  return (
    <Seg
      a={[c[0] - u[0] * 600, c[1] - u[1] * 600]}
      b={[c[0] + u[0] * 600, c[1] + u[1] * 600]}
      color={color}
      width={width}
      dashed={dashed}
    />
  );
}

type Anchor = 'start' | 'middle' | 'end';

function place(p: Pt, label: string, away: Pt) {
  const l = Math.hypot(away[0], away[1]) || 1;
  const [ux, uy] = [away[0] / l, away[1] / l];
  const wide = label.length * 6.5;
  const anchor: Anchor = ux > 0.35 ? 'start' : ux < -0.35 ? 'end' : 'middle';
  const x = p[0] + ux * 11;
  const y = p[1] + uy * 13 + 4;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - wide : x - wide / 2;
  const shift = Math.max(0, 4 - left) - Math.max(0, left + wide - (W - 4));
  return { x: x + shift, y, anchor, left, wide, shift };
}

/** Of the gaps between two crossing perpendicular lines, the one where a label fits best. */
export function clearest(p: Pt, label: string, d: Pt): Pt {
  const l = Math.hypot(d[0], d[1]) || 1;
  const u: Pt = [d[0] / l, d[1] / l];
  const score = (g: Pt) => {
    const { y, left, wide, shift } = place(p, label, g);
    const corners = [left - p[0], left + wide - p[0]].flatMap((cx) =>
      [y - 10 - p[1], y + 2 - p[1]].map((cy): Pt => [cx, cy]),
    );
    const room = (nx: number, ny: number) => {
      const ds = corners.map(([cx, cy]) => cx * nx + cy * ny);
      const [lo, hi] = [Math.min(...ds), Math.max(...ds)];
      return lo > 0 ? lo : hi < 0 ? -hi : Math.max(lo, -hi);
    };
    const clear = Math.min(room(u[1], -u[0]), room(u[0], u[1]));
    return shift || y < 14 || y > H - 6 ? clear - 1000 : clear;
  };
  const options: Pt[] = [1, -1].flatMap((a) =>
    [1, -1].map((b): Pt => [a * u[0] - b * u[1], a * u[1] + b * u[0]]),
  );
  return options.reduce((best, g) => (score(g) > score(best) ? g : best));
}

export function Dot({
  p,
  label,
  color = INK,
  r = 3.5,
  below,
  away,
}: {
  p: Pt;
  label?: string;
  color?: string;
  r?: number;
  below?: boolean;
  /** Screen direction in which to push the label. */
  away?: Pt;
}) {
  const right = p[0] > W * 0.7;
  const spot: { x: number; y: number; anchor: Anchor } =
    away && label
      ? place(p, label, away)
      : {
          x: p[0] + (right ? -8 : 8),
          y: p[1] + (below ? 16 : -8),
          anchor: right ? 'end' : 'start',
        };
  return (
    <g>
      <circle cx={p[0]} cy={p[1]} r={r} style={{ fill: color }} />
      {label && (
        <text
          x={spot.x}
          y={Math.min(H - 6, Math.max(14, spot.y))}
          textAnchor={spot.anchor}
          style={{
            fill: INK,
            paintOrder: 'stroke',
            stroke: 'var(--card, #fff)',
            strokeWidth: 3,
            strokeLinejoin: 'round',
          }}
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** Direction from one point toward another. */
export const toward = (from: Pt, to: Pt): Pt => [to[0] - from[0], to[1] - from[1]];

export const pts = (ps: Pt[]) => ps.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

import { formatValue, leadOf, type Values } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = '#18181b';
export const MUTED = '#71717a';
export const ACCENT = '#2563a8';
export const FILL = '#e8eef6';

export const short = (v: number) => String(Number(v.toPrecision(4)));

/** Headline, a picture, then the remaining results, leaving out empty ones. */
export function Layout({
  spec,
  outputs,
  inputs = {},
  hide = [],
  note,
  children,
}: Pick<ViewProps, 'spec' | 'outputs'> & {
  /** Needed when `headline` depends on an input. */
  inputs?: Values;
  hide?: string[];
  note?: ReactNode;
  children?: ReactNode;
}) {
  const all = Object.keys(spec.outputs);
  const head = leadOf(spec, inputs, outputs) ?? all[0];
  const keys = all.filter((k) => k !== head);
  const text = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  const shown = keys.filter((k) => !hide.includes(k) && outputs[k] !== null);
  return (
    <>
      <Headline
        label={spec.outputs[head].label}
        value={
          <span data-output={head} data-long={text(head).length > 18 || undefined}>
            {text(head)}
          </span>
        }
        note={note ?? spec.outputs[head].help}
      />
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
    </>
  );
}

export const W = 400;
export const H = 240;

export function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="fx-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        style={{ maxWidth: 480, margin: '0 auto' }}
      >
        {children}
      </svg>
    </figure>
  );
}

/** Maps points into the figure, keeping proportions and flipping y upward. */
export function fitter(pts: [number, number][], pad = 36, side = pad) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((W - 2 * side) / (x1 - x0 || 1e-300), (H - 2 * pad) / (y1 - y0 || 1e-300));
  const s = Number.isFinite(k) ? k : 1;
  return ([x, y]: [number, number]): [number, number] => [
    W / 2 + (x - (x0 + x1) / 2) * s,
    H / 2 - (y - (y0 + y1) / 2) * s,
  ];
}

export const path = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ');

/** A triangle with side c along the bottom. Vertex i sits opposite side i. */
export function Triangle({
  sides,
  angles,
  names = ['a', 'b', 'c'],
}: {
  sides: number[];
  angles: number[];
  names?: string[];
}) {
  const [a, b, c] = sides;
  const t = (angles[0] * Math.PI) / 180;
  const raw: [number, number][] = [
    [0, 0],
    [c, 0],
    [b * Math.cos(t), b * Math.sin(t)],
  ];
  const map = fitter(raw, 36, 90);
  const p = raw.map(map);
  const g = [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3];
  const away = (x: number, y: number, d: number) => {
    const l = Math.hypot(x - g[0], y - g[1]) || 1;
    return { x: x + ((x - g[0]) / l) * d, y: y + ((y - g[1]) / l) * d + 4 };
  };
  const anchor = (x: number) => (x < g[0] - 8 ? 'end' : x > g[0] + 8 ? 'start' : 'middle');
  return (
    <Figure label={`Triangle with sides ${sides.map(short).join(', ')}`}>
      <polygon points={path(p)} fill={FILL} stroke={INK} strokeWidth={1.5} strokeLinejoin="round" />
      {[a, b, c].map((s, i) => {
        const u = p[(i + 1) % 3];
        const v = p[(i + 2) % 3];
        const m = away((u[0] + v[0]) / 2, (u[1] + v[1]) / 2, 14);
        return (
          <text
            key={i}
            x={m.x}
            y={m.y}
            textAnchor={i === 2 ? 'middle' : anchor(m.x)}
            style={{ fill: INK }}
          >
            {names[i]} = {short(s)}
          </text>
        );
      })}
      {angles.map((d, i) => {
        const m = away(p[i][0], p[i][1], 14);
        return (
          <text key={i} x={m.x} y={m.y} textAnchor={anchor(m.x)}>
            {Number(d.toFixed(1))}°
          </text>
        );
      })}
    </Figure>
  );
}

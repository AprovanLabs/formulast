import { formatNumber, formatValue } from 'formulast';
import { Figures, Headline, Results, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';
import { precise } from './common';

export const INK = '#18181b';
export const MUTED = '#8a8a93';
export const ACCENT = '#2563a8';
export const WARM = '#b4532a';
export const FILL = '#c9d9ec';

export const short = (v: number) => formatNumber(Number(v.toPrecision(3)));

/** Headline, a picture, then the remaining single-value results that are present. */
export function Layout({
  spec,
  outputs,
  hide = [],
  note,
  children,
  after,
}: Pick<ViewProps, 'spec' | 'outputs'> & {
  hide?: string[];
  note?: ReactNode;
  children?: ReactNode;
  after?: ReactNode;
}) {
  const [head, ...keys] = Object.keys(spec.outputs);
  const text = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  return (
    <>
      <Headline
        label={spec.outputs[head].label}
        value={<span data-output={head}>{text(head)}</span>}
        note={note ?? spec.outputs[head].help}
      />
      {children}
      <Figures
        items={keys
          .filter((k) => !hide.includes(k) && outputs[k] !== null && !Array.isArray(outputs[k]))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{text(k)}</span>,
          }))}
      />
      {after}
    </>
  );
}

export const W = 440;

export function Figure({
  label,
  height = 220,
  children,
}: {
  label: string;
  height?: number;
  children: ReactNode;
}) {
  return (
    <figure className="fx-chart">
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
        {children}
      </svg>
    </figure>
  );
}

/** A bell curve with the region between two z values shaded. */
export function Bell({
  mean,
  sd,
  from,
  to,
  label,
}: {
  mean: number;
  sd: number;
  from: number;
  to: number;
  label: string;
}) {
  const lim = 4;
  const base = 170;
  const X = (z: number) => 20 + ((Math.max(-lim, Math.min(lim, z)) + lim) / (2 * lim)) * (W - 40);
  const Y = (z: number) => base - 150 * Math.exp((-z * z) / 2);
  const line = (a: number, b: number) =>
    Array.from({ length: 81 }, (_, i) => {
      const z = a + ((b - a) * i) / 80;
      return `${X(z).toFixed(1)} ${Y(z).toFixed(1)}`;
    }).join(' L');
  const a = Math.max(-lim, from);
  const b = Math.min(lim, to);
  const marks = [from, to].filter((z) => Number.isFinite(z) && Math.abs(z) <= lim);
  return (
    <Figure label={label} height={196}>
      {b > a && <path d={`M${X(a)} ${base} L${line(a, b)} L${X(b)} ${base} Z`} fill={FILL} />}
      <path d={`M${line(-lim, lim)}`} fill="none" stroke={INK} strokeWidth={1.5} />
      <line x1={20} x2={W - 20} y1={base} y2={base} stroke={MUTED} />
      {marks.map((z, i) => (
        <line key={i} x1={X(z)} x2={X(z)} y1={Y(z)} y2={base} stroke={ACCENT} strokeWidth={2} />
      ))}
      {[-3, -2, -1, 0, 1, 2, 3].map((z) => (
        <text key={z} x={X(z)} y={base + 18} textAnchor="middle">
          {short(mean + z * sd)}
        </text>
      ))}
    </Figure>
  );
}

/** A scatter plot with axes fitted to the data. */
export function Scatter({
  points,
  fit,
  label,
}: {
  points: { x: number; y: number }[];
  fit?: (x: number) => number;
  label: string;
}) {
  const xs = points.map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const ys = points.map((p) => p.y).concat(fit ? [fit(x0), fit(x1)] : []);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const [L, R, T, B] = [52, W - 16, 12, 200];
  const X = (x: number) => L + 8 + ((x - x0) / (x1 - x0)) * (R - L - 16);
  const Y = (y: number) => B - 8 - ((y - y0) / (y1 - y0)) * (B - T - 16);
  return (
    <Figure label={label} height={226}>
      <path d={`M${L} ${T} V${B} H${R}`} fill="none" stroke="#a1a1aa" />
      <text x={L - 6} y={Y(y1) + 4} textAnchor="end">
        {short(y1)}
      </text>
      <text x={L - 6} y={Y(y0) + 4} textAnchor="end">
        {short(y0)}
      </text>
      <text x={X(x0)} y={B + 18} textAnchor="middle">
        {short(x0)}
      </text>
      <text x={X(x1)} y={B + 18} textAnchor="end">
        {short(x1)}
      </text>
      {fit && (
        <line
          x1={X(x0)}
          y1={Y(fit(x0))}
          x2={X(x1)}
          y2={Y(fit(x1))}
          stroke={ACCENT}
          strokeWidth={2}
        />
      )}
      {points.map((p, i) => (
        <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={3.5} fill={INK} fillOpacity={0.75}>
          <title>{`(${p.x}, ${p.y})`}</title>
        </circle>
      ))}
    </Figure>
  );
}

/** The standard results, keeping small percentages readable. */
export function Precise({
  spec,
  outputs,
  groups,
}: Pick<ViewProps, 'spec' | 'outputs'> & { groups?: Parameters<typeof precise>[2] }) {
  const shown = precise(spec, outputs, groups);
  return <Results spec={shown.spec} outputs={shown.outputs} />;
}

import { formatValue, leadOf, pointerOf } from 'formulast';
import { Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = 'var(--ink)';
export const MUTED = 'var(--muted)';
export const EDGE = 'var(--edge)';
export const ACCENT = 'var(--brand, #2563a8)';
export const WASH = 'var(--brand-wash, #e8eef6)';
export const WARM = '#c2571a';

export type Pt = [number, number];

/** Headline, a drawing, then the other results. */
export function Layout({
  spec,
  inputs,
  outputs,
  children,
}: Pick<ViewProps, 'spec' | 'inputs' | 'outputs'> & { children: ReactNode }) {
  const head = leadOf(spec, inputs, outputs);
  const pointer = pointerOf(spec);
  const keys = Object.keys(spec.outputs).filter(
    (k) => k !== head && k !== pointer && outputs[k] !== null && outputs[k] !== undefined,
  );
  const text = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  return (
    <>
      {head && (
        <Headline
          label={spec.outputs[head].label}
          value={
            <span data-output={head} data-long={text(head).length > 18 || undefined}>
              {text(head)}
            </span>
          }
          note={spec.outputs[head].help}
        />
      )}
      {children}
      <Figures
        items={keys
          .filter((k) => spec.outputs[k].kind !== 'table')
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{text(k)}</span>,
          }))}
      />
      {keys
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

export function Sketch({
  label,
  height,
  caption,
  children,
}: {
  label: string;
  height: number;
  caption?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="fx-chart" style={{ margin: '12px 0' }}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={label}
        style={{ maxWidth: 480, margin: '0 auto' }}
      >
        {children}
      </svg>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Maps points into the sketch at one scale, y upward. */
export function fit(pts: Pt[], height: number, padX = 40, padY = 30) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(
    x1 > x0 ? (W - 2 * padX) / (x1 - x0) : Infinity,
    y1 > y0 ? (height - 2 * padY) / (y1 - y0) : Infinity,
  );
  const s = Number.isFinite(k) ? k : 1;
  const map = ([x, y]: Pt): Pt => [
    W / 2 + (x - (x0 + x1) / 2) * s,
    height / 2 - (y - (y0 + y1) / 2) * s,
  ];
  return { map, s };
}

export const line = (pts: Pt[]) =>
  pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

export const brief = (v: number) => String(Number(v.toPrecision(4)));

// Interface pieces shared by the tile layout, room area sketch, and room layout views.
import { prepare, type Spec, type Values } from 'formulast';
import { Results, type ViewProps } from 'formulast/ui';
import { type ReactNode, useState } from 'react';
import { num } from './w3-spaces-plan';

type Shown = ViewProps['spec'];

/** The live inputs when they are valid, else those of the last good run. */
export function now(spec: Shown, live: Values, good: Values): Record<string, any> {
  const r = prepare(spec.inputs, live);
  return r.ok ? r.inputs : good;
}

/** Holds the drawn area still during a drag. */
export function useHeld<T>(area: T): [T, (on: boolean) => void] {
  const [held, hold] = useState<{ v: T } | null>(null);
  return [held ? held.v : area, (on) => hold(on ? { v: area } : null)];
}

export function Bar({ children, label }: { children: ReactNode; label: string }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a row of buttons
    <div className="fx-brushes" role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function Btn({
  children,
  on,
  onClick,
  off,
  swatch,
}: {
  children: ReactNode;
  on?: boolean;
  onClick: () => void;
  off?: boolean;
  swatch?: string;
}) {
  return (
    <button type="button" className="fx-act" aria-pressed={on} disabled={off} onClick={onClick}>
      {swatch && <i style={{ background: swatch }} />}
      {children}
    </button>
  );
}

export function Key({ items, hint }: { items: [string, string][]; hint?: string }) {
  return (
    <figure className="fx-chart">
      <figcaption>
        {items.map(([c, t]) => (
          <span key={t}>
            <i style={{ background: c, border: '1px solid var(--edge)' }} />
            {t}
          </span>
        ))}
        {hint && <span className="fx-axis">{hint}</span>}
      </figcaption>
    </figure>
  );
}

export const Label = ({
  x,
  y,
  children,
  size = 13,
  fill = 'var(--ink)',
  bold,
  anchor = 'middle',
  halo,
}: {
  x: number;
  y: number;
  children: ReactNode;
  size?: number;
  fill?: string;
  bold?: boolean;
  anchor?: 'start' | 'middle' | 'end';
  halo?: boolean;
}) => (
  <text
    x={x}
    y={y}
    fontSize={size}
    fill={fill}
    fontWeight={bold ? 600 : 400}
    textAnchor={anchor}
    pointerEvents="none"
    {...(halo
      ? { stroke: '#fff', strokeWidth: 3.5, paintOrder: 'stroke', strokeLinejoin: 'round' }
      : {})}
  >
    {children}
  </text>
);

export const Knob = ({ color = 'var(--brand)' }: { color?: string }) => (
  <rect x={-6} y={-6} width={12} height={12} rx={2} fill="#fff" stroke={color} strokeWidth={3} />
);

/** The standard results with the drawing folded away, since the canvas already shows it. */
export function Below({ spec, inputs, outputs }: { spec: Shown; inputs: Values; outputs: Values }) {
  const { svg, ...rest } = spec.outputs as Record<string, Spec>;
  const main = { ...spec, outputs: rest, layout: undefined };
  const only = {
    ...spec,
    outputs: { svg },
    chart: undefined,
    moreCharts: undefined,
    headline: false as const,
  };
  return (
    <>
      <Results spec={main} inputs={inputs} outputs={outputs} />
      <details className="fx-more">
        <summary>Drawing to download</summary>
        <Results spec={only} inputs={inputs} outputs={outputs} />
      </details>
    </>
  );
}

/** Overall width and depth written outside a frame. */
export const Dims = ({
  box: [L, T, R, B],
  w,
  h,
  unit,
  off = 16,
}: {
  box: readonly number[];
  w: number;
  h: number;
  unit: string;
  off?: number;
}) => (
  <>
    <Label x={(L + R) / 2} y={T - off} bold>
      {`${num(w)} ${unit}`}
    </Label>
    <g transform={`rotate(-90 ${L - off} ${(T + B) / 2})`}>
      <Label x={L - off} y={(T + B) / 2} bold>
        {`${num(h)} ${unit}`}
      </Label>
    </g>
  </>
);

export const clean = (v: number) => Number(v.toPrecision(10)) + 0;

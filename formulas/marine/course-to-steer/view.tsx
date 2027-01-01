import { formatValue, leadOf, radians } from 'formulast';
import { Figures, Headline, Results, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

const INK = 'var(--ink, #18181b)';
const MUTED = 'var(--muted, #6b6b74)';
const LINE = 'var(--edge, #d0d0d5)';
const ACCENT = 'var(--hue, #2563a8)';

/** The headline, a drawing, and then the remaining results. */
function Figured({
  inputs,
  outputs,
  spec,
  label,
  box = '0 0 400 260',
  children,
}: Pick<ViewProps, 'inputs' | 'outputs' | 'spec'> & {
  label: string;
  box?: string;
  children: ReactNode;
}) {
  const lead = leadOf(spec, inputs, outputs);
  const keys = Object.keys(spec.outputs).filter((k) => k !== lead && outputs[k] != null);
  const many = keys.filter((k) => Array.isArray(outputs[k]));
  const tables = {
    ...spec,
    headline: undefined,
    outputs: Object.fromEntries(many.map((k) => [k, spec.outputs[k]])),
  };
  const text = lead ? formatValue(spec.outputs[lead], outputs[lead]) : '';
  return (
    <>
      {lead && (
        <Headline
          label={spec.outputs[lead].label}
          note={spec.outputs[lead].help}
          value={
            <span data-output={lead} data-long={text.length > 18 || undefined}>
              {text}
            </span>
          }
        />
      )}
      <svg
        viewBox={box}
        role="img"
        aria-label={label}
        style={{
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
          display: 'block',
          fontSize: 13,
          fill: MUTED,
        }}
      >
        {children}
      </svg>
      <Figures
        items={keys
          .filter((k) => !many.includes(k))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
          }))}
      />
      {many.length > 0 && <Results spec={tables} outputs={outputs} inputs={inputs} />}
    </>
  );
}

type P = [number, number];
const deg = (d: number) => `${String(Math.round(d) % 360).padStart(3, '0')}°`;

function Arrow({ a, b, color, dash }: { a: P; b: P; color: string; dash?: string }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1) return null;
  const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const k = Math.min(11, len);
  const base: P = [b[0] - ux * k, b[1] - uy * k];
  const head = [
    b,
    [base[0] - uy * k * 0.45, base[1] + ux * k * 0.45],
    [base[0] + uy * k * 0.45, base[1] - ux * k * 0.45],
  ];
  return (
    <g>
      <line
        x1={a[0]}
        y1={a[1]}
        x2={base[0]}
        y2={base[1]}
        strokeWidth={2}
        strokeDasharray={dash}
        style={{ stroke: color }}
      />
      <polygon points={head.map((p) => p.join(',')).join(' ')} style={{ fill: color }} />
    </g>
  );
}

export default function View({ inputs, outputs, spec }: ViewProps) {
  const vec = (d: number, v: number): P => [v * Math.sin(radians(d)), -v * Math.cos(radians(d))];
  const water = vec(outputs.steer, inputs.speed);
  const ground = vec(inputs.track, outputs.sog);
  const pts: P[] = [[0, 0], water, ground];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(320 / Math.max(x1 - x0, 1e-6), 170 / Math.max(y1 - y0, 1e-6));
  const at = (p: P): P => [200 + (p[0] - (x0 + x1) / 2) * k, 110 + (p[1] - (y0 + y1) / 2) * k];
  const rows: [string, string, string?][] = [
    [`Steer ${deg(outputs.steer)} at ${inputs.speed} kt`, ACCENT],
    [`Current ${deg(inputs.set)} at ${inputs.drift} kt`, MUTED, '5 4'],
    [`Track ${deg(inputs.track)} at ${outputs.sog.toFixed(1)} kt`, INK],
  ];
  return (
    <Figured
      inputs={inputs}
      outputs={outputs}
      spec={spec}
      box="0 0 400 290"
      label={`Vector triangle, north up. ${rows.map((r) => r[0]).join('. ')}.`}
    >
      <text x={392} y={16} textAnchor="end">
        N ↑
      </text>
      <Arrow a={at([0, 0])} b={at(ground)} color={INK} />
      <Arrow a={at([0, 0])} b={at(water)} color={ACCENT} />
      <Arrow a={at(water)} b={at(ground)} color={MUTED} dash="5 4" />
      <circle cx={at([0, 0])[0]} cy={at([0, 0])[1]} r={4} style={{ fill: INK }} />
      <line x1={20} x2={380} y1={218} y2={218} style={{ stroke: LINE }} />
      {rows.map(([t, c, d], n) => (
        <g key={t}>
          <line
            x1={90}
            x2={120}
            y1={236 + n * 20}
            y2={236 + n * 20}
            strokeWidth={2}
            strokeDasharray={d}
            style={{ stroke: c }}
          />
          <text x={130} y={240 + n * 20} style={{ fill: INK }}>
            {t}
          </text>
        </g>
      ))}
    </Figured>
  );
}

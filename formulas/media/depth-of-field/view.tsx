import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const { total: _t, ...shown } = spec.outputs;
  const unit = inputs.unit;
  const s = inputs.distance;
  const end = o.far === null ? Math.max(s, o.near * 2) * 1.5 : o.far + (o.far - o.near) * 0.6;
  const start =
    o.far !== null && o.far - o.near < s * 0.3 ? Math.max(0, o.near - (o.far - o.near) * 0.6) : 0;
  const x = (v: number) => 10 + ((v - start) / (end - start)) * 400;
  const right = o.far === null ? 410 : x(o.far);
  const patch: Record<string, Record<string, unknown>> = {};
  for (const k of ['near', 'far', 'inFront', 'behind', 'hyperfocal'])
    patch[k] = { unit, help: undefined, decimals: o[k] !== null && o[k] < 1 ? 3 : 2 };
  return (
    <>
      <Shown spec={{ ...spec, outputs: shown }} outputs={o} patch={patch} />
      <svg
        viewBox="0 0 420 70"
        role="img"
        aria-label="Sharp zone around the subject"
        style={{ width: '100%', maxWidth: 520 }}
      >
        <line x1={10} x2={410} y1={30} y2={30} stroke="#a1a1aa" />
        <rect
          x={x(o.near)}
          y={20}
          width={Math.max(1, right - x(o.near))}
          height={20}
          fill="#d4d4d8"
        />
        <line x1={x(s)} x2={x(s)} y1={14} y2={46} stroke="#18181b" strokeWidth={2} />
        <text
          x={Math.min(370, Math.max(50, x(s)))}
          y={11}
          textAnchor="middle"
          fontSize={12}
          fill="#18181b"
        >
          Subject
        </text>
        <text x={10} y={64} fontSize={12} fill="#52525b">
          {start === 0 ? 'Camera' : `${start.toFixed(2)} ${unit}`}
        </text>
        <text x={410} y={64} textAnchor="end" fontSize={12} fill="#52525b">
          {o.far === null ? '∞' : `${end.toFixed(1)} ${unit}`}
        </text>
      </svg>
    </>
  );
}

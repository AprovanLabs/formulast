import type { ViewProps } from 'formulast/ui';
import { Drawing, guide, ink, label } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const pts: { hole: number; at: number }[] = outputs.points;
  const [c, r] = [180, 125];
  const size = Math.max(2.5, Math.min(9, (Math.PI * r * outputs.spacing) / 360 / 1.6));
  const every = Math.ceil(pts.length / 24);
  const pos = (a: number, d: number) => {
    const t = (a * Math.PI) / 180;
    return [c + d * Math.cos(t), c - d * Math.sin(t)];
  };
  return (
    <Drawing spec={spec} outputs={outputs} inputs={inputs} title="Hole pattern" height={360}>
      <path
        d={`M${c - r - 14} ${c}H${c + r + 14}M${c} ${c - r - 14}V${c + r + 14}`}
        style={{ ...guide, stroke: 'var(--edge)' }}
      />
      <circle cx={c} cy={c} r={r} style={guide} />
      {pts.map((p, k) => {
        const [x, y] = pos(p.at, r);
        const [lx, ly] = pos(p.at, r + size + 14);
        return (
          <g key={p.hole}>
            <circle
              cx={x}
              cy={y}
              r={size}
              style={{ ...ink, fill: k === 0 ? 'var(--ink)' : 'var(--wash)' }}
            />
            {k % every === 0 && (
              <text x={lx} y={ly + 4.5} style={label}>
                {p.hole}
              </text>
            )}
          </g>
        );
      })}
    </Drawing>
  );
}

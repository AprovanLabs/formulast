import type { ViewProps } from 'formulast/ui';
import { ACCENT, fit, INK, Layout, line, type Pt, Sketch, WASH } from '../_shared/sketch';

export default function View({ spec, inputs, outputs: o }: ViewProps) {
  const rows = o.points as { point: string; north: number; east: number }[];
  const H = 300;
  const raw: Pt[] = rows.map((r) => [r.east, r.north]);
  const { map } = fit(raw, H, 50, 30);
  const pts = raw.map(map);
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const every = Math.ceil(pts.length / 24);
  return (
    <Layout spec={spec} inputs={inputs} outputs={o}>
      <Sketch
        label="Plan of the adjusted traverse, north up"
        height={H}
        caption={<span>Adjusted traverse, north up</span>}
      >
        <polygon
          points={line(pts)}
          fill={WASH}
          stroke={ACCENT}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {pts.map((p, i) => {
          const dx = p[0] - cx;
          const dy = p[1] - cy;
          const l = Math.hypot(dx, dy) || 1;
          const start = i === pts.length - 1;
          return (
            <g key={i}>
              <circle cx={p[0]} cy={p[1]} r={start ? 5 : 3.5} fill={start ? INK : ACCENT} />
              {(i % every === 0 || start) && (
                <text
                  x={p[0] + (dx / l) * 14}
                  y={p[1] + (dy / l) * 14 + 4}
                  textAnchor={dx < -l * 0.4 ? 'end' : dx > l * 0.4 ? 'start' : 'middle'}
                  style={{ fill: INK }}
                >
                  {rows[i].point.slice(0, 8)}
                </text>
              )}
            </g>
          );
        })}
      </Sketch>
    </Layout>
  );
}

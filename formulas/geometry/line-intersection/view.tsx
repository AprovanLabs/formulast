import type { ViewProps } from 'formulast/ui';
import { ACCENT, Figure, fitter, INK, Layout, MUTED } from '../_shared/view';

type P = [number, number];

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const ends: P[] = [
    [i.x1, i.y1],
    [i.x2, i.y2],
    [i.x3, i.y3],
    [i.x4, i.y4],
  ];
  const hit: P | null = o.x === null ? null : [o.x, o.y];
  const span = Math.max(...ends.map((p) => Math.hypot(p[0] - ends[0][0], p[1] - ends[0][1])));
  const near = hit && Math.hypot(hit[0] - ends[0][0], hit[1] - ends[0][1]) < 20 * span ? hit : null;
  const map = fitter(near ? [...ends, near] : ends, 24);
  const [a, b, c, d] = ends.map(map);
  const m = near && map(near);
  return (
    <Layout spec={spec} outputs={o}>
      <Figure label={`Two lines: ${o.point}`}>
        {[
          [a, b, INK],
          [c, d, MUTED],
        ].map(([p, q, color], k) => {
          const [s, e] = [p as P, q as P];
          return (
            <g key={k} stroke={color as string}>
              {m && <line x1={s[0]} y1={s[1]} x2={m[0]} y2={m[1]} strokeDasharray="4 4" />}
              <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} strokeWidth={2} />
              <circle cx={s[0]} cy={s[1]} r={3} fill={color as string} />
              <circle cx={e[0]} cy={e[1]} r={3} fill={color as string} />
            </g>
          );
        })}
        {m && o.overlapEndX !== null ? (
          <line
            x1={m[0]}
            y1={m[1]}
            x2={map([o.overlapEndX, o.overlapEndY])[0]}
            y2={map([o.overlapEndX, o.overlapEndY])[1]}
            stroke={ACCENT}
            strokeWidth={6}
          />
        ) : (
          m && <circle cx={m[0]} cy={m[1]} r={5} fill={ACCENT} />
        )}
      </Figure>
    </Layout>
  );
}

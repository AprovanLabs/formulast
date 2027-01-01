import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  Axes,
  at,
  Dot,
  Framed,
  frame,
  MUTED,
  type Pt,
  pts,
  Seg,
  Sketch,
  toward,
} from '../_shared/sketch';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const c: Pt = [o.cx, o.cy];
  const r = o.radius;
  const P: Pt[] = [
    [i.x1, i.y1],
    [i.x2, i.y2],
    [i.x3, i.y3],
  ];
  const { map, k } = frame(
    [
      [c[0] - r, c[1] - r],
      [c[0] + r, c[1] + r],
    ],
    36,
  );
  const C = map(c);
  const S = P.map(map);
  return (
    <Framed spec={spec} outputs={o} inputs={i} head="radius">
      <Sketch label={`Circle of radius ${o.radius} centered at ${o.center}`}>
        <Axes map={map} />
        <polygon
          points={pts(S)}
          fill="none"
          style={{ stroke: MUTED }}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <circle
          cx={C[0]}
          cy={C[1]}
          r={r * k}
          fill="none"
          style={{ stroke: ACCENT }}
          strokeWidth={2}
        />
        <Seg a={C} b={S[0]} color={ACCENT} width={1} />
        <Dot p={C} label={at(c)} color={ACCENT} away={toward(S[0], C)} />
        {S.map((s, n) => (
          <Dot key={n} p={s} label={at(P[n])} away={toward(C, s)} />
        ))}
      </Sketch>
    </Framed>
  );
}

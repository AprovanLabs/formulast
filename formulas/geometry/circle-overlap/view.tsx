import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  Axes,
  Dot,
  Framed,
  frame,
  INK,
  MUTED,
  type Pt,
  Seg,
  Sketch,
} from '../_shared/sketch';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const box = (x: number, y: number, r: number): Pt[] => [
    [x - r, y - r],
    [x + r, y + r],
  ];
  const { map, k } = frame([...box(i.x1, i.y1, i.r1), ...box(i.x2, i.y2, i.r2)], 28);
  const A = map([i.x1, i.y1]);
  const B = map([i.x2, i.y2]);
  const P = o.ix1 === null ? null : map([o.ix1, o.iy1]);
  const Q = o.ix2 === null ? null : map([o.ix2, o.iy2]);
  return (
    <Framed spec={spec} outputs={o} inputs={i} head="overlap" hide={['ix1', 'iy1', 'ix2', 'iy2']}>
      <Sketch label={`Two circles: ${o.relation}`}>
        <defs>
          <clipPath id="overlap-clip">
            <circle cx={A[0]} cy={A[1]} r={i.r1 * k} />
          </clipPath>
        </defs>
        <Axes map={map} />
        <circle
          cx={B[0]}
          cy={B[1]}
          r={i.r2 * k}
          clipPath="url(#overlap-clip)"
          style={{ fill: ACCENT }}
          fillOpacity={0.18}
        />
        <circle
          cx={A[0]}
          cy={A[1]}
          r={i.r1 * k}
          fill="none"
          style={{ stroke: ACCENT }}
          strokeWidth={2}
        />
        <circle
          cx={B[0]}
          cy={B[1]}
          r={i.r2 * k}
          fill="none"
          style={{ stroke: INK }}
          strokeWidth={1.5}
          strokeDasharray="6 3"
        />
        {P && Q && <Seg a={P} b={Q} color={MUTED} width={1} />}
        <Dot p={A} label="1" color={ACCENT} r={3} />
        <Dot p={B} label="2" r={3} below />
        {P && <Dot p={P} />}
        {Q && <Dot p={Q} />}
      </Sketch>
    </Framed>
  );
}

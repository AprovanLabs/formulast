import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  Axes,
  at,
  clearest,
  Dot,
  Framed,
  frame,
  MUTED,
  type Pt,
  Sketch,
  Through,
} from '../_shared/sketch';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const m: number | null = o.slope;
  const d: Pt = m === null ? [0, 1] : [1, m];
  const n: Pt = [-d[1], d[0]];
  const p: Pt = i.x1 !== null ? [i.x1, i.y1] : m === null ? [o.xIntercept, 0] : [0, o.yIntercept];
  const q: Pt | null = i.given === 'points' ? [i.x2, i.y2] : null;
  const other: Pt | null = i.px !== null ? [i.px, i.py] : null;
  const known: Pt[] = [p];
  if (q) known.push(q);
  if (other) known.push(other);
  const reach = Math.max(...known.map((k) => Math.max(Math.abs(k[0]), Math.abs(k[1]))), 1);
  const box: Pt[] = [...known, [0, 0]];
  for (const c of [
    o.xIntercept !== null ? [o.xIntercept, 0] : null,
    o.yIntercept !== null ? [0, o.yIntercept] : null,
  ] as (Pt | null)[])
    if (c && Math.max(Math.abs(c[0]), Math.abs(c[1])) <= 3 * reach) box.push(c);
  const xs = box.map((b) => b[0]);
  const ys = box.map((b) => b[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 4;
  box.push([p[0] - span * 0.4, p[1] - span * 0.4], [p[0] + span * 0.4, p[1] + span * 0.4]);
  const { map } = frame(box, 24);
  const flip = (v: Pt): Pt => [v[0], -v[1]];
  const legend = [
    { text: 'Line', color: ACCENT },
    { text: 'Perpendicular', color: MUTED, dashed: true },
  ];
  if (other) legend.push({ text: 'Parallel', color: MUTED, dashed: false });
  const gap = (v: Pt) => clearest(map(v), at(v), flip(d));
  return (
    <Framed spec={spec} outputs={o} inputs={i} head="slopeIntercept">
      <Sketch label={`Graph of ${o.slopeIntercept}`} legend={legend}>
        <Axes map={map} />
        <Through p={map(other ?? p)} d={flip(n)} color={MUTED} dashed />
        {other && <Through p={map(other)} d={flip(d)} color={MUTED} />}
        <Through p={map(p)} d={flip(d)} color={ACCENT} width={2.5} />
        <Dot p={map(p)} label={at(p)} color={ACCENT} away={gap(p)} />
        {q && <Dot p={map(q)} label={at(q)} color={ACCENT} away={gap(q)} />}
        {other && <Dot p={map(other)} label={at(other)} color={MUTED} away={gap(other)} />}
      </Sketch>
    </Framed>
  );
}

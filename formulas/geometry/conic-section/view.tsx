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
  pts,
  Sketch,
} from '../_shared/sketch';

type Row = { part: number; x: number; y: number; name: string };

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const curve: Row[] = o.curve;
  const keys: Row[] = o.points;
  const parts = [...new Set(curve.map((c) => c.part))].map((n) => ({
    n,
    ps: curve.filter((c) => c.part === n).map((c): Pt => [c.x, c.y]),
  }));
  const all: Pt[] = [
    ...parts.filter((p) => p.n < 3).flatMap((p) => p.ps),
    ...keys.map((k): Pt => [k.x, k.y]),
  ];
  const { map } = frame(all.length ? all : [[0, 0]], 24);
  return (
    <Framed spec={spec} outputs={o} inputs={inputs} head="kind" hide={['points']} fold={['curve']}>
      {parts.length > 0 && (
        <Sketch label={`Plot of the ${o.kind}`}>
          <Axes map={map} />
          {parts.map((p) => (
            <polyline
              key={p.n}
              points={pts(p.ps.map(map))}
              fill="none"
              style={{ stroke: p.n > 2 ? MUTED : ACCENT }}
              strokeWidth={p.n > 2 ? 1 : 2}
              strokeDasharray={p.n > 2 ? '5 4' : undefined}
            />
          ))}
          {keys.map((k, n) => (
            <Dot
              key={n}
              p={map([k.x, k.y])}
              color={k.name === 'Focus' ? INK : MUTED}
              r={k.name === 'Focus' ? 4 : 2.5}
              label={k.name === 'Focus' ? 'F' : k.name === 'Center' ? 'C' : undefined}
            />
          ))}
        </Sketch>
      )}
    </Framed>
  );
}

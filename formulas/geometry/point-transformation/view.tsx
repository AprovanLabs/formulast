import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  Axes,
  Dot,
  Framed,
  frame,
  MUTED,
  type Pt,
  pts,
  Seg,
  Sketch,
} from '../_shared/sketch';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const rows: { x0: number; y0: number; x: number; y: number }[] = o.table;
  const before = rows.map((r): Pt => [r.x0, r.y0]);
  const after = rows.map((r): Pt => [r.x, r.y]);
  const c: Pt = [i.centerX, i.centerY];
  const { map } = frame([...before, ...after, c], 28);
  const A = before.map(map);
  const B = after.map(map);
  const C = map(c);
  const shape = (P: Pt[], color: string, dashed: boolean) => (
    <g>
      {P.length > 1 && (
        <polygon
          points={pts(P)}
          style={{ stroke: color, fill: dashed ? 'none' : color }}
          fillOpacity={0.1}
          strokeWidth={dashed ? 1.5 : 2}
          strokeDasharray={dashed ? '5 4' : undefined}
          strokeLinejoin="round"
        />
      )}
      {P.length <= 30 &&
        P.map((p, n) => <Dot key={n} p={p} color={color} r={n === 0 ? 4.5 : 2.5} />)}
    </g>
  );
  return (
    <Framed spec={spec} outputs={o} inputs={i} head="result">
      <Sketch
        label="Original and transformed points"
        legend={[
          { text: 'Before', color: MUTED, dashed: true },
          { text: 'After', color: ACCENT },
        ]}
      >
        <Axes map={map} />
        {rows.length <= 12 &&
          A.map((p, n) => <Seg key={n} a={p} b={B[n]} color="var(--edge)" width={1} />)}
        {shape(A, MUTED, true)}
        {shape(B, ACCENT, false)}
        <Seg a={[C[0] - 6, C[1]]} b={[C[0] + 6, C[1]]} />
        <Seg a={[C[0], C[1] - 6]} b={[C[0], C[1] + 6]} />
      </Sketch>
    </Framed>
  );
}

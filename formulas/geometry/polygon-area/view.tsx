import type { ViewProps } from 'formulast/ui';
import { ACCENT, FILL, Figure, fitter, INK, Layout, path } from '../_shared/view';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const regular = inputs.mode === 'regular';
  let pts: [number, number][];
  let c: [number, number] = [o.centroidX, o.centroidY];
  if (regular) {
    const n: number = inputs.sides;
    const R: number = o.circumradius;
    pts = Array.from({ length: n }, (_, i) => {
      const t = -Math.PI / 2 + Math.PI / n + (2 * Math.PI * i) / n;
      return [R * Math.cos(t), R * Math.sin(t)];
    });
    c = [0, 0];
  } else pts = inputs.vertices.map((v: { x: number; y: number }) => [v.x, v.y]);
  const map = fitter(pts, 16);
  const [cx, cy] = map(c);
  const bottom = map([0, -o.apothem]);
  return (
    <Layout spec={spec} outputs={o}>
      <Figure label={`Outline of a ${pts.length}-sided polygon`}>
        <polygon
          points={path(pts.map(map))}
          fill={FILL}
          stroke={INK}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        {regular && (
          <>
            <line
              x1={cx}
              y1={cy}
              x2={bottom[0]}
              y2={bottom[1]}
              stroke={ACCENT}
              strokeDasharray="4 3"
            />
            <text x={cx + 6} y={(cy + bottom[1]) / 2 + 4} style={{ fill: ACCENT }}>
              apothem
            </text>
          </>
        )}
        <circle cx={cx} cy={cy} r={3.5} fill={ACCENT} />
      </Figure>
    </Layout>
  );
}

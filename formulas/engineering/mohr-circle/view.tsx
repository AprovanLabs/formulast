import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  brief,
  EDGE,
  fit,
  INK,
  Layout,
  MUTED,
  type Pt,
  Sketch,
  W,
  WARM,
} from '../_shared/sketch';

export default function View({ spec, inputs, outputs: o }: ViewProps) {
  const c = o.average as number;
  const r = o.shear as number;
  const span = Math.max(r, Math.abs(c) * 0.2, 1e-9);
  const H = 280;
  const { map, s } = fit(
    [
      [Math.min(0, c - span), -span],
      [Math.max(0, c + span), span],
    ],
    H,
    56,
    28,
  );
  const [cx, cy] = map([c, 0]);
  const [zx] = map([0, 0]);
  // Shear on the x face plots downward, so the circle turns with the element.
  const X = map([inputs.sx, -inputs.txy]);
  const Y = map([inputs.sy, inputs.txy]);
  const R: Pt | null = o.rx === null ? null : map([o.rx, -o.rt]);
  const tag = (p: Pt, t: string, fill = INK) => {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const l = Math.hypot(dx, dy) || 1;
    return (
      <text
        x={p[0] + (dx / l) * 12}
        y={p[1] + (dy / l) * 12 + 4}
        textAnchor={dx < -l * 0.4 ? 'end' : dx > l * 0.4 ? 'start' : 'middle'}
        style={{ fill, fontWeight: 600 }}
      >
        {t}
      </text>
    );
  };
  const tight = r * s < 50;
  // Keep each principal stress label on the side of the axis away from X or Y.
  const labelY = (dir: number) => {
    const near = (X[0] - cx) * dir >= 0 ? X : Y;
    return near[1] > cy + 1 ? cy - 8 : cy + 16;
  };
  return (
    <Layout spec={spec} inputs={inputs} outputs={o}>
      <Sketch
        label="Mohr’s circle for these stresses"
        height={H}
        caption={
          <>
            <span>
              <i style={{ background: INK }} />X and Y faces
            </span>
            {R && (
              <span>
                <i style={{ background: WARM }} />
                Rotated x′ face
              </span>
            )}
            <span className="fx-axis">Stresses in MPa</span>
          </>
        }
      >
        <line x1={8} x2={W - 8} y1={cy} y2={cy} stroke={EDGE} />
        <line x1={zx} x2={zx} y1={8} y2={H - 8} stroke={EDGE} />
        <text
          x={W - 8}
          y={cy - 6 + (r > 0 && cx + r * s > W - 80 && labelY(1) < cy ? 22 : 0)}
          textAnchor="end"
        >
          σ
        </text>
        <text x={zx + 6} y={16}>
          τ
        </text>
        <circle cx={cx} cy={cy} r={r * s} fill="none" stroke={ACCENT} strokeWidth={2} />
        {r > 0 && (
          <>
            <line x1={X[0]} y1={X[1]} x2={Y[0]} y2={Y[1]} stroke={INK} strokeWidth={1.5} />
            {R && (
              <line
                x1={cx}
                y1={cy}
                x2={R[0]}
                y2={R[1]}
                stroke={WARM}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            )}
            {R && <circle cx={R[0]} cy={R[1]} r={4} fill={WARM} />}
            <circle cx={X[0]} cy={X[1]} r={4} fill={INK} />
            <circle cx={Y[0]} cy={Y[1]} r={4} fill={INK} />
            {!tight && tag(X, 'X')}
            {!tight && tag(Y, 'Y')}
            <circle cx={cx + r * s} cy={cy} r={3.5} fill={ACCENT} />
            <circle cx={cx - r * s} cy={cy} r={3.5} fill={ACCENT} />
            <text x={cx + r * s + 6} y={labelY(1)} style={{ fill: ACCENT }}>
              σ₁ {brief(o.s1)}
            </text>
            <text x={cx - r * s - 6} y={labelY(-1)} textAnchor="end" style={{ fill: ACCENT }}>
              σ₂ {brief(o.s2)}
            </text>
          </>
        )}
        <circle cx={cx} cy={cy} r={2.5} fill={MUTED} />
      </Sketch>
    </Layout>
  );
}

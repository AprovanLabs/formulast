import type { ViewProps } from 'formulast/ui';
import { ACCENT, EDGE, fit, INK, Layout, line, MUTED, type Pt, Sketch } from '../_shared/sketch';

export default function View({ spec, inputs, outputs: o }: ViewProps) {
  const d = (inputs.delta * Math.PI) / 180;
  const flip = inputs.turn === 'left' ? -1 : 1;
  // Drawn symmetric about the vertical, PI on top, in units of the radius.
  const at = (a: number): Pt => [flip * Math.sin(a), Math.cos(a)];
  const arc = Array.from({ length: 61 }, (_, i) => at(-d / 2 + (d * i) / 60));
  const pi: Pt = [0, 1 / Math.cos(d / 2)];
  const [pc, pt] = [arc[0], arc[60]];
  const ext = 0.3 * Math.tan(d / 2);
  const back = (p: Pt): Pt => {
    const l = Math.hypot(p[0] - pi[0], p[1] - pi[1]);
    return [p[0] + ((p[0] - pi[0]) / l) * ext, p[1] + ((p[1] - pi[1]) / l) * ext];
  };
  const showCenter = d > 1.3;
  const frame: Pt[] = [pi, back(pc), back(pt), ...arc, ...(showCenter ? [[0, 0] as Pt] : [])];
  const xs = frame.map((p) => p[0]);
  const ys = frame.map((p) => p[1]);
  const aspect = (Math.max(...ys) - Math.min(...ys)) / (Math.max(...xs) - Math.min(...xs));
  const H = Math.min(280, Math.max(110, 260 * aspect + 80));
  const { map } = fit(frame, H, 70, 40);
  const seg = (a: Pt, b: Pt, stroke: string, dash?: string) => {
    const [p, q] = [map(a), map(b)];
    return <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={stroke} strokeDasharray={dash} />;
  };
  const dot = (p: Pt, t: string, dx: number, dy: number, anchor: 'start' | 'middle' | 'end') => {
    const [x, y] = map(p);
    return (
      <g>
        <circle cx={x} cy={y} r={4} fill={INK} />
        <text x={x + dx} y={y + dy} textAnchor={anchor} style={{ fill: INK }}>
          {t}
        </text>
      </g>
    );
  };
  const gap = Math.abs(map(pc)[0] - map(pt)[0]);
  const side = (p: Pt, t: string) => {
    const [x, y] = map(p);
    // Push the labels apart when the two ends sit close together.
    const out = Math.sign(x - 200) * Math.max(0, 60 - gap / 2);
    return (
      <g>
        <circle cx={x} cy={y} r={4} fill={INK} />
        <text
          x={Math.min(340, Math.max(60, x + out))}
          y={y + 20}
          textAnchor="middle"
          style={{ fill: INK, paintOrder: 'stroke', stroke: '#fff', strokeWidth: 4 }}
        >
          {t}
        </text>
      </g>
    );
  };
  return (
    <Layout spec={spec} inputs={inputs} outputs={o}>
      <Sketch label="Plan of the horizontal curve" height={H}>
        {showCenter && seg([0, 0], pc, EDGE, '4 3')}
        {showCenter && seg([0, 0], pt, EDGE, '4 3')}
        {showCenter && <circle cx={map([0, 0])[0]} cy={map([0, 0])[1]} r={2.5} fill={MUTED} />}
        {seg(pc, pt, EDGE, '4 3')}
        <polyline points={line([back(pc), pi, back(pt)].map(map))} fill="none" stroke={MUTED} />
        <polyline points={line(arc.map(map))} fill="none" stroke={ACCENT} strokeWidth={3} />
        {dot(pi, 'PI', 0, -10, 'middle')}
        {side(pc, `PC ${o.pc}`)}
        {side(pt, `PT ${o.pt}`)}
      </Sketch>
    </Layout>
  );
}

import type { ViewProps } from 'formulast/ui';
import { ACCENT, FILL, Figure, H, INK, Layout, MUTED, W } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  const R = 100;
  const cx = W / 2;
  const cy = H / 2;
  const half = (o.theta * Math.PI) / 360;
  const dx = R * Math.sin(half);
  const y = cy - R * Math.cos(half);
  const arc = `M${cx - dx} ${y} A${R} ${R} 0 ${o.theta > 180 ? 1 : 0} 1 ${cx + dx} ${y}`;
  return (
    <Layout spec={spec} outputs={o}>
      <Figure label={`Circular segment spanning ${o.theta.toFixed(1)} degrees`}>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke="#d4d4d8" />
        <path d={`${arc} Z`} fill={FILL} />
        <path
          d={`M${cx - dx} ${y} L${cx} ${cy} L${cx + dx} ${y}`}
          fill="none"
          stroke={MUTED}
          strokeDasharray="3 3"
        />
        <line x1={cx - dx} y1={y} x2={cx + dx} y2={y} stroke={INK} strokeWidth={1.5} />
        <line x1={cx} y1={y} x2={cx} y2={cy - R} stroke={INK} strokeDasharray="2 2" />
        <path d={arc} fill="none" stroke={ACCENT} strokeWidth={3} />
        <circle cx={cx} cy={cy} r={2.5} fill={INK} />
        <text x={cx + dx + 10} y={y + 4}>
          chord
        </text>
        <text x={cx + 8} y={cy - R - 6} style={{ fill: ACCENT }}>
          arc
        </text>
      </Figure>
    </Layout>
  );
}

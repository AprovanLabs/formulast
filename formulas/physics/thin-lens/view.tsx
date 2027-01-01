import type { ViewProps } from 'formulast/ui';
import { BLUE, Figured, GREY, INK, RUST } from '../_shared/figure';

function Upright({
  x,
  h,
  color,
  dashed,
}: {
  x: number;
  h: number;
  color: string;
  dashed?: boolean;
}) {
  const tip = 120 - h;
  const d = h > 0 ? 1 : -1;
  return (
    <g stroke={color} strokeWidth={2.5} fill="none">
      <line x1={x} y1={120} x2={x} y2={tip} strokeDasharray={dashed ? '4 3' : undefined} />
      <polyline points={`${x - 5},${tip + 7 * d} ${x},${tip} ${x + 5},${tip + 7 * d}`} />
    </g>
  );
}

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const fl: number = inputs.focalLength;
  const d: number = inputs.objectDistance;
  const i: number = o.imageDistance;
  const m: number = o.magnification;
  const reach = Math.max(d, 2 * Math.abs(fl));
  const span = Math.min(Math.max(reach, Math.abs(i)), reach * 3);
  const sx = 180 / span;
  const X = (v: number) => 200 + v * sx;
  const h = 90 / Math.max(1, Math.min(Math.abs(m), 3));
  const far = Math.abs(i) > span;
  const real = i > 0;
  // Height (screen y) on the ray through the far focus, extended to the right edge.
  const edge = span * 1.2;
  const yAt = (v: number) => 120 - h * (1 - v / fl);
  const ray = { stroke: GREY, strokeWidth: 1, fill: 'none' };
  return (
    <Figured outputs={o} spec={spec} box="0 0 400 262" label={`Ray diagram. ${o.kind}.`}>
      <defs>
        <clipPath id="lens-clip">
          <rect width={400} height={240} />
        </clipPath>
      </defs>
      <g clipPath="url(#lens-clip)">
        <line x1={0} x2={400} y1={120} y2={120} stroke="#d4d4d8" />
        <path
          d={
            fl > 0
              ? 'M200 15 Q214 120 200 225 Q186 120 200 15Z'
              : 'M192 15 H208 Q198 120 208 225 H192 Q202 120 192 15Z'
          }
          fill="#eef3f9"
          stroke={BLUE}
        />
        <polyline points={`${X(-d)},${120 - h} 200,${120 - h} ${X(edge)},${yAt(edge)}`} {...ray} />
        <line x1={X(-d)} y1={120 - h} x2={X(edge)} y2={120 + (h * edge) / d} {...ray} />
        {!real && (
          <g strokeDasharray="4 3">
            <line x1={200} y1={120 - h} x2={X(i)} y2={yAt(i)} {...ray} />
            <line x1={X(-d)} y1={120 - h} x2={X(i)} y2={120 - h * m} {...ray} />
          </g>
        )}
        {[-1, 1].map((k) => (
          <g key={k}>
            <circle cx={X(k * fl)} cy={120} r={3} fill={INK} />
            <text x={X(k * fl)} y={136} textAnchor="middle">
              F
            </text>
          </g>
        ))}
        <Upright x={X(-d)} h={h} color={INK} />
        {!far && <Upright x={X(i)} h={h * m} color={RUST} dashed={!real} />}
      </g>
      <line x1={8} x2={30} y1={252} y2={252} stroke={INK} strokeWidth={2.5} />
      <text x={36} y={256} fill={INK}>
        Object
      </text>
      <line
        x1={100}
        x2={122}
        y1={252}
        y2={252}
        stroke={RUST}
        strokeWidth={2.5}
        strokeDasharray={real ? undefined : '4 3'}
      />
      <text x={128} y={256} fill={RUST}>
        {far ? 'Image (off the drawing)' : real ? 'Image' : 'Virtual image'}
      </text>
    </Figured>
  );
}

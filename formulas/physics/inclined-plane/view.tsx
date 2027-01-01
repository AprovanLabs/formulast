import { radians } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { BLUE, Figured, GREY, INK, PALE, RUST } from '../_shared/figure';

function Arrow({
  x,
  y,
  from,
  len,
  color,
}: {
  x: number;
  y: number;
  from: number;
  len: number;
  color: string;
}) {
  if (len <= 0) return null;
  const end = from + Math.max(len, 10);
  const [ex, ey] = [x * end, y * end];
  const head = (s: number) => `${ex - x * 8 - y * 4 * s},${ey - y * 8 + x * 4 * s}`;
  return (
    <g>
      <line x1={x * from} y1={y * from} x2={ex} y2={ey} stroke={color} strokeWidth={2.5} />
      <polygon points={`${ex},${ey} ${head(1)} ${head(-1)}`} fill={color} />
    </g>
  );
}

const KEY = [
  ['Pull', BLUE],
  ['Friction', RUST],
  ['Normal', GREY],
] as const;

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const a = radians(inputs.angle);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const L = 220;
  const x0 = 200 - (L * c) / 2;
  const y0 = 225;
  const cx = x0 + (L / 2) * c - 14 * s;
  const cy = y0 - (L / 2) * s - 14 * c;
  const k = 70 / Math.hypot(o.pull, o.normal);
  return (
    <Figured
      outputs={o}
      spec={spec}
      box="0 0 400 272"
      label={`Block on a ${inputs.angle}° slope: ${o.outcome}`}
    >
      <polygon
        points={`${x0},${y0} ${x0 + L * c},${y0} ${x0 + L * c},${y0 - L * s}`}
        fill={PALE}
        stroke={GREY}
      />
      <line x1={20} x2={380} y1={y0} y2={y0} stroke={GREY} />
      <text x={x0} y={y0 + 18}>
        {inputs.angle}°
      </text>
      <g transform={`translate(${cx} ${cy})`}>
        <rect
          x={-20}
          y={-14}
          width={40}
          height={28}
          fill="#fff"
          stroke={INK}
          strokeWidth={1.5}
          transform={`rotate(${-inputs.angle})`}
        />
        <Arrow x={-s} y={-c} from={14} len={o.normal * k} color={GREY} />
        <Arrow x={-c} y={s} from={20} len={o.pull * k} color={BLUE} />
        <Arrow x={c} y={-s} from={20} len={o.frictionForce * k} color={RUST} />
      </g>
      {KEY.map(([name, color], i) => (
        <g key={name} transform={`translate(${70 + i * 95} 262)`}>
          <line x2={22} stroke={color} strokeWidth={2.5} />
          <text x={28} y={4} fill={color}>
            {name}
          </text>
        </g>
      ))}
    </Figured>
  );
}

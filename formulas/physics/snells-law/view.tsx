import { radians } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { BLUE, Figured, GREY, INK, RUST } from '../_shared/figure';

const tint = (n: number) => `rgba(37, 99, 168, ${Math.min(0.35, (n - 1) * 0.3)})`;

export default function View({ inputs, outputs: o, spec, set }: ViewProps) {
  const a = radians(inputs.angle);
  const r = o.refracted === null ? null : radians(o.refracted);
  const L = 115;
  const [dx, dy] = [L * Math.sin(a), L * Math.cos(a)];
  return (
    <Figured
      after={
        <div>
          <button
            type="button"
            className="fx-link"
            onClick={() => {
              set('n1', inputs.n2);
              set('n2', inputs.n1);
            }}
          >
            Swap materials
          </button>
        </div>
      }
      outputs={o}
      spec={spec}
      box="0 0 400 240"
      label={`Light path at the boundary. ${o.outcome}.`}
    >
      <rect width={400} height={120} fill={tint(inputs.n1)} />
      <rect y={120} width={400} height={120} fill={tint(inputs.n2)} />
      <rect x={0.5} y={0.5} width={399} height={239} fill="none" stroke="#e4e4e7" />
      <line x1={0} x2={400} y1={120} y2={120} stroke={INK} />
      <line x1={200} x2={200} y1={8} y2={232} stroke={GREY} strokeDasharray="4 4" />
      <line x1={200 - dx} y1={120 - dy} x2={200} y2={120} stroke={BLUE} strokeWidth={3} />
      <line
        x1={200}
        y1={120}
        x2={200 + dx}
        y2={120 - dy}
        stroke={RUST}
        strokeWidth={1 + o.reflected / 50}
        strokeOpacity={0.35 + o.reflected / 160}
      />
      {r !== null && (
        <line
          x1={200}
          y1={120}
          x2={200 + L * Math.sin(r)}
          y2={120 + L * Math.cos(r)}
          stroke={BLUE}
          strokeWidth={3}
        />
      )}
      <text x={10} y={110} fill={INK}>
        n = {inputs.n1}
      </text>
      <text x={10} y={138} fill={INK}>
        n = {inputs.n2}
      </text>
      <text x={10} y={20} fill={BLUE}>
        In {inputs.angle}°
      </text>
      <text x={390} y={20} textAnchor="end" fill={RUST}>
        Reflected {o.reflected.toFixed(0)}%
      </text>
      <text x={390} y={228} textAnchor="end" fill={BLUE}>
        {r === null ? 'No light passes' : `Out ${o.refracted.toFixed(1)}°`}
      </text>
    </Figured>
  );
}

import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const half = (o.horizontal * Math.PI) / 360;
  const r = 130;
  const dx = r * Math.sin(half);
  const dy = r * Math.cos(half);
  const p = { unit: inputs.unit, help: undefined };
  return (
    <>
      <Shown spec={spec} outputs={o} patch={{ frameWidth: p, frameHeight: p }} />
      <svg
        viewBox="0 0 280 150"
        role="img"
        aria-label="Horizontal angle of view seen from above"
        style={{ width: '100%', maxWidth: 300 }}
      >
        <path
          d={`M140 140 L${140 - dx} ${140 - dy} A${r} ${r} 0 0 1 ${140 + dx} ${140 - dy} Z`}
          fill="#e4e4e7"
          stroke="#18181b"
        />
        <circle cx={140} cy={140} r={4} fill="#18181b" />
      </svg>
    </>
  );
}

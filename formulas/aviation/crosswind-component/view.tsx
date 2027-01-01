import { radians } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { ACCENT, Figured, INK, LINE, WASH } from '../_shared/figure';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const [cx, cy] = [200, 130];
  // The runway points up; the wind arrives from `a` clockwise of it.
  const a = radians(inputs.windFrom - inputs.runway);
  const [ux, uy] = [Math.sin(a), -Math.cos(a)];
  const [tx, ty] = [cx + ux * 110, cy + uy * 110];
  const [hx, hy] = [cx + ux * 22, cy + uy * 22];
  const head = [
    [hx, hy],
    [hx + ux * 14 - uy * 7, hy + uy * 14 + ux * 7],
    [hx + ux * 14 + uy * 7, hy + uy * 14 - ux * 7],
  ];
  return (
    <Figured
      inputs={inputs}
      outputs={outputs}
      spec={spec}
      label={`Runway pointing up, with wind arriving ${Math.round(outputs.angle)}° off it.`}
    >
      <circle cx={cx} cy={cy} r={110} fill="none" style={{ stroke: LINE }} />
      <rect x={cx - 16} y={cy - 100} width={32} height={200} style={{ fill: WASH, stroke: LINE }} />
      <line
        x1={cx}
        x2={cx}
        y1={cy - 90}
        y2={cy + 70}
        strokeDasharray="8 8"
        style={{ stroke: LINE }}
      />
      <text x={cx} y={cy + 92} textAnchor="middle" style={{ fill: INK, fontSize: 11 }}>
        {String(Math.round(inputs.runway / 10) || 36).padStart(2, '0')}
      </text>
      {inputs.windSpeed > 0 && (
        <>
          <path
            d={`M${tx} ${ty}V${cy}H${cx}`}
            fill="none"
            strokeDasharray="4 4"
            style={{ stroke: ACCENT }}
          />
          <line
            x1={tx}
            y1={ty}
            x2={hx + ux * 10}
            y2={hy + uy * 10}
            strokeWidth={3}
            style={{ stroke: ACCENT }}
          />
          <polygon points={head.map((p) => p.join(',')).join(' ')} style={{ fill: ACCENT }} />
        </>
      )}
      <text x={8} y={20} style={{ fill: ACCENT }}>
        Wind {Math.round(inputs.windFrom)}°
      </text>
      <text x={8} y={38}>
        {inputs.windSpeed} kt
      </text>
      <text x={392} y={20} textAnchor="end" style={{ fill: INK }}>
        Runway {Math.round(inputs.runway)}°
      </text>
    </Figured>
  );
}

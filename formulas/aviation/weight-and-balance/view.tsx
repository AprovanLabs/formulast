import { formatNumber } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { ACCENT, BAD, Figured, LINE, MUTED, WASH } from '../_shared/figure';

type P = { arm: number; weight: number };

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const env: P[] = inputs.envelope;
  const take = { arm: o.cg, weight: o.weight, ok: o.status === 'Within limits' };
  const land =
    o.landingCg === null
      ? null
      : { arm: o.landingCg, weight: o.landingWeight, ok: o.landingStatus === 'Within limits' };
  const all = [...env, take, ...(land ? [land] : [])];
  const span = (vs: number[]) => {
    const [a, b] = [Math.min(...vs), Math.max(...vs)];
    const pad = (b - a) * 0.12 || 1;
    return [a - pad, b + pad];
  };
  const [x0, x1] = span(all.map((p) => p.arm));
  const [y0, y1] = span(all.map((p) => p.weight));
  const [L, R, T, B] = [56, 388, 24, 222];
  const x = (v: number) => L + ((v - x0) / (x1 - x0)) * (R - L);
  const y = (v: number) => B - ((v - y0) / (y1 - y0)) * (B - T);
  const short = (v: number) => formatNumber(Number(v.toPrecision(4)));
  const arms = env.map((p) => p.arm);
  const ws = env.map((p) => p.weight);
  const dot = (p: P & { ok: boolean }, name: string, below: boolean) => (
    <g>
      <circle cx={x(p.arm)} cy={y(p.weight)} r={5} style={{ fill: p.ok ? ACCENT : BAD }} />
      <text
        x={x(p.arm)}
        y={y(p.weight) + (below ? 19 : -10)}
        textAnchor="middle"
        strokeWidth={4}
        paintOrder="stroke"
        style={{ fill: p.ok ? ACCENT : BAD, stroke: WASH }}
      >
        {name}
      </text>
    </g>
  );
  return (
    <Figured
      inputs={inputs}
      outputs={o}
      spec={spec}
      label={`Loading plotted on the center of gravity envelope: ${o.status}.`}
    >
      <path d={`M${L} ${T}V${B}H${R}`} fill="none" style={{ stroke: LINE }} />
      <polygon
        points={env.map((p) => `${x(p.arm)},${y(p.weight)}`).join(' ')}
        strokeWidth={1.5}
        style={{ fill: WASH, stroke: MUTED }}
      />
      {[Math.min(...arms), Math.max(...arms)].map((v) => (
        <text key={v} x={x(v)} y={B + 16} textAnchor="middle" style={{ fontSize: 11 }}>
          {short(v)}
        </text>
      ))}
      {[Math.min(...ws), Math.max(...ws)].map((v) => (
        <text key={v} x={L - 6} y={y(v) + 4} textAnchor="end" style={{ fontSize: 11 }}>
          {short(v)}
        </text>
      ))}
      <text x={(L + R) / 2} y={256} textAnchor="middle">
        Center of gravity ({spec.outputs.cg.unit})
      </text>
      <text transform={`translate(12 ${(T + B) / 2}) rotate(-90)`} textAnchor="middle">
        Weight ({spec.outputs.weight.unit})
      </text>
      {land && (
        <line
          x1={x(take.arm)}
          y1={y(take.weight)}
          x2={x(land.arm)}
          y2={y(land.weight)}
          strokeDasharray="4 3"
          style={{ stroke: ACCENT }}
        />
      )}
      {dot(take, land ? 'Takeoff' : 'Loaded', false)}
      {land && dot(land, 'Landing', true)}
    </Figured>
  );
}

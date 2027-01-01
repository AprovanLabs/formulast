import type { ViewProps } from 'formulast/ui';
import {
  ACCENT,
  brief,
  Dot,
  EDGE,
  Framed,
  H,
  INK,
  MUTED,
  type Pt,
  Seg,
  Sketch,
  toward,
  W,
} from '../_shared/sketch';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const toDeg = (v: number) =>
    i.units === 'deg' ? v : i.units === 'rad' ? (v * 180) / Math.PI : v * 180;
  const R = 100;
  const C: Pt = [W / 2, H / 2];
  const on = (d: number, r = R): Pt => [
    C[0] + r * Math.cos((d * Math.PI) / 180),
    C[1] - r * Math.sin((d * Math.PI) / 180),
  ];
  const inverse = i.mode === 'inverse';
  const t = inverse ? ((toDeg(o.principal) % 360) + 360) % 360 : toDeg(o.coterminal);
  const p = on(t);
  const arc = 26;
  const e = on(t, arc);
  const other =
    inverse && o.second !== null
      ? [toDeg(o.first), toDeg(o.second)].find((a) => Math.abs(a - t) > 1e-6)
      : undefined;
  return (
    <Framed spec={spec} outputs={o} inputs={i} head={inverse ? 'principal' : 'sin'}>
      <Sketch label={`Unit circle with an angle of ${brief(t)} degrees`}>
        <Seg a={[C[0] - R - 20, C[1]]} b={[C[0] + R + 20, C[1]]} color={EDGE} width={1} />
        <Seg a={[C[0], C[1] - R - 20]} b={[C[0], C[1] + R + 20]} color={EDGE} width={1} />
        <circle cx={C[0]} cy={C[1]} r={R} fill="none" style={{ stroke: MUTED }} strokeWidth={1} />
        {t > 0.01 && (
          <path
            d={`M ${C[0] + arc} ${C[1]} A ${arc} ${arc} 0 ${t > 180 ? 1 : 0} 0 ${e[0]} ${e[1]}`}
            fill="none"
            style={{ stroke: INK }}
            strokeWidth={1}
          />
        )}
        {other !== undefined && (
          <>
            <Seg a={C} b={on(other)} color={MUTED} dashed />
            <Dot
              p={on(other)}
              color={MUTED}
              label={`${brief(other)}°`}
              away={toward(C, on(other))}
            />
          </>
        )}
        {!inverse && (
          <>
            <Seg a={C} b={[p[0], C[1]]} color={MUTED} width={3} />
            <Seg a={[p[0], C[1]]} b={p} color={MUTED} dashed />
          </>
        )}
        <Seg a={C} b={p} color={ACCENT} width={2.5} />
        <Dot
          p={p}
          color={ACCENT}
          r={4.5}
          label={inverse ? `${brief(t)}°` : `(${brief(o.cos)}, ${brief(o.sin)})`}
          away={toward(C, p)}
        />
      </Sketch>
    </Framed>
  );
}

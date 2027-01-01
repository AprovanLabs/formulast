import type { ViewProps } from 'formulast/ui';
import { Figured, INK } from '../_shared/figure';

const mins = (s: string | null) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);

/** A span of the 24-hour bar, wrapping past midnight. */
function Band({ from, to, color }: { from: number; to: number; color: string }) {
  const len = Math.min(1440, to - from);
  const a = ((from % 1440) + 1440) % 1440;
  const x = (m: number) => (m / 1440) * 400;
  const first = Math.min(len, 1440 - a);
  return (
    <g fill={color}>
      <rect x={x(a)} y={10} width={x(first)} height={28} />
      {len > first && <rect x={0} y={10} width={x(len - first)} height={28} />}
    </g>
  );
}

/** The span above the horizon between a rise and a set, either of which may be missing. */
function between(rise: number | null, set: number | null): [number, number] | null {
  if (rise !== null && set !== null) return [rise, set < rise ? set + 1440 : set];
  if (rise !== null) return [rise, 1440];
  if (set !== null) return [0, set];
  return null;
}

export default function View({ outputs: o, spec }: ViewProps) {
  const len = o.daylightHours * 60;
  const day = between(o.sunriseMinutes, o.sunsetMinutes) ?? (len > 0 ? [0, 1440] : null);
  const tw = between(mins(o.dawn), mins(o.dusk)) ?? (len > 0 ? [0, 1440] : null);
  return (
    <Figured
      outputs={o}
      spec={spec}
      hide={['sunrise', 'sunset', 'sunriseMinutes', 'sunsetMinutes']}
      box="0 0 400 62"
      width={640}
      label={`Daylight over 24 hours: ${o.daylight}`}
    >
      <Band from={0} to={1440} color={INK} />
      {tw && <Band from={tw[0]} to={tw[1]} color="#7d8fa8" />}
      {day && <Band from={day[0]} to={day[1]} color="#f2c14e" />}
      {[0, 6, 12, 18, 24].map((h) => (
        <text
          key={h}
          x={(h / 24) * 400}
          y={56}
          textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}
        >
          {String(h).padStart(2, '0')}:00
        </text>
      ))}
    </Figured>
  );
}

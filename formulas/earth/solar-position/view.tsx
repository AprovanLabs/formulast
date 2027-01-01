import { radians } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { Figured, GREY, INK, RUST } from '../_shared/figure';

const at = (az: number, el: number) => {
  const r = (100 * (90 - Math.max(0, el))) / 90;
  return [120 + r * Math.sin(radians(az)), 120 - r * Math.cos(radians(az))];
};

export default function View({ outputs: o, spec }: ViewProps) {
  let d = '';
  let pen = false;
  for (const p of o.path) {
    if (p.elevation < 0) {
      pen = false;
      continue;
    }
    const [x, y] = at(p.azimuth, p.elevation);
    d += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    pen = true;
  }
  const up = o.elevation > 0;
  const [x, y] = at(o.azimuth, o.elevation);
  const [sx, sy] = at(o.azimuth + 180, 90 - Math.min(60, 60 * (1 - o.elevation / 90)));
  return (
    <Figured
      outputs={o}
      spec={spec}
      box="0 0 240 240"
      width={280}
      label={`Sky map: sun at ${o.azimuth.toFixed(0)}°, ${o.elevation.toFixed(0)}° high`}
    >
      <circle cx={120} cy={120} r={100} fill="#f7f7f8" stroke={GREY} />
      {[30, 60].map((e) => (
        <circle key={e} cx={120} cy={120} r={(100 * (90 - e)) / 90} fill="none" stroke="#dcdce0" />
      ))}
      {[
        ['N', 120, 13],
        ['E', 231, 124],
        ['S', 120, 236],
        ['W', 9, 124],
      ].map(([t, tx, ty]) => (
        <text key={t} x={tx} y={ty} textAnchor="middle" fill={INK}>
          {t}
        </text>
      ))}
      <path d={d} fill="none" stroke="#d9a21b" strokeWidth={2} strokeDasharray="5 3" />
      {up && (
        <line x1={120} y1={120} x2={sx} y2={sy} stroke={INK} strokeWidth={4} strokeOpacity={0.5} />
      )}
      <circle cx={120} cy={120} r={3} fill={INK} />
      <circle
        cx={x}
        cy={y}
        r={9}
        fill={up ? '#f2b01e' : '#fff'}
        stroke={up ? RUST : GREY}
        strokeWidth={1.5}
      />
    </Figured>
  );
}

import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { H, W, WithFigure } from '../_shared/view';

export default function View({ spec, inputs, outputs: o }: ViewProps) {
  const whole = o.sweep >= 360;
  const deg = whole ? 360 : o.sweep;
  const half = (deg * Math.PI) / 360;
  const R = o.cutHem;
  const r = o.cutWaist;
  // The shape opens downward, centered on the vertical axis.
  const at = (rad: number, a: number): [number, number] => [rad * Math.sin(a), rad * Math.cos(a)];
  const pts: [number, number][] = [[0, 0]];
  for (let i = 0; i <= 72; i++) {
    const a = -half + (2 * half * i) / 72;
    pts.push(at(R, a), at(r, a));
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((W - 24) / (x1 - x0), (H - 24) / (y1 - y0));
  const map = ([x, y]: [number, number]): [number, number] => [
    W / 2 + (x - (x0 + x1) / 2) * k,
    H / 2 + (y - (y0 + y1) / 2) * k,
  ];
  const p = (rad: number, a: number) =>
    map(at(rad, a))
      .map((v) => v.toFixed(2))
      .join(' ');
  const arc = (rad: number, from: number, to: number) =>
    `A${rad * k} ${rad * k} 0 ${Math.abs(to - from) > Math.PI ? 1 : 0} ${to < from ? 1 : 0} ${p(rad, to)}`;
  const ring = (rad: number) =>
    `M${p(rad, 0)}${arc(rad, 0, -Math.PI)}${arc(rad, -Math.PI, -2 * Math.PI)}Z`;
  const curve = (rad: number) => (whole ? ring(rad) : `M${p(rad, half)}${arc(rad, half, -half)}`);
  const outline = whole
    ? `${ring(R)}${ring(r)}`
    : `${curve(R)}L${p(r, -half)}${arc(r, -half, half)}Z`;

  const shown = whole ? Math.round(360 / o.pieceAngle) : o.pieces;
  const start = whole ? 0 : -half;
  const step = (o.pieceAngle * Math.PI) / 180;
  const seams = whole && shown === 1 ? 0 : whole ? shown : shown - 1;
  let lines = '';
  for (let i = 0; i < seams; i++) {
    const a = start + step * (whole ? i : i + 1);
    lines += `M${p(r, a)}L${p(R, a)}`;
  }
  const [cx, cy] = map([0, 0]);
  const mark = step / 2 + start;
  const text = (key: string) => formatValue({ ...spec.outputs[key], decimals: 1 }, o[key]);
  const count = `${o.pieces} ${o.pieces === 1 ? 'piece' : 'pieces'}`;
  const caption =
    o.sweep > 360
      ? `One of two circles, ${count} in all. Hem radius ${text('hemRadius')}.`
      : `Laid flat in ${count}. Hem radius ${text('hemRadius')}.`;
  return (
    <WithFigure
      spec={spec}
      inputs={inputs}
      outputs={o}
      label={`Circle skirt laid flat. ${caption}`}
      caption={caption}
    >
      <path
        d={outline}
        fillRule="evenodd"
        style={{ fill: 'var(--wash)', stroke: 'var(--ink)', strokeWidth: 1.5 }}
      />
      <path
        d={curve(o.radius) + curve(o.hemRadius)}
        style={{ fill: 'none', stroke: 'var(--muted)', strokeWidth: 0.75, strokeDasharray: '3 3' }}
      />
      {lines && <path d={lines} style={{ fill: 'none', stroke: 'var(--ink)', strokeWidth: 1 }} />}
      <path
        d={`M${cx} ${cy}L${p(o.radius, mark)}`}
        style={{ fill: 'none', stroke: 'var(--muted)', strokeWidth: 1 }}
      />
      <circle cx={cx} cy={cy} r={2.5} style={{ fill: 'var(--ink)' }} />
    </WithFigure>
  );
}

import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { H, W, WithFigure } from '../_shared/view';

export default function View({ spec, inputs, outputs: o }: ViewProps) {
  const qw: number = o.quiltWidth;
  const ql: number = o.quiltLength;
  const k = Math.min((W - 16) / qw, (H - 16) / ql);
  const x0 = (W - qw * k) / 2;
  const y0 = (H - ql * k) / 2;
  const border = (qw - o.centerWidth) / 2;
  const s: number = o.sashingUsed ?? 0;
  const add = o.outerSashing ? 1 : -1;
  const c: number = o.columns;
  const r: number = o.rows;
  const b = (o.centerWidth - (c + add) * s) / c;
  const lead = o.outerSashing ? s : 0;
  const cx = x0 + border * k;
  const cy = y0 + border * k;
  const rect = (x: number, y: number, w: number, h: number) =>
    `M${x.toFixed(2)} ${y.toFixed(2)}h${(w * k).toFixed(2)}v${(h * k).toFixed(2)}h${(-w * k).toFixed(2)}Z`;
  const X = (i: number) => cx + (lead + i * (b + s)) * k;
  const Y = (j: number) => cy + (lead + j * (b + s)) * k;
  let blocks = '';
  for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) blocks += rect(X(i), Y(j), b, b);
  let stones = '';
  if (o.stones) {
    const first = o.outerSashing ? 0 : b;
    for (let j = 0; j < r + add; j++)
      for (let i = 0; i < c + add; i++)
        stones += rect(cx + (first + i * (b + s)) * k, cy + (first + j * (b + s)) * k, s, s);
  }
  const thin = b * k < 6;
  const text = (key: string) => formatValue(spec.outputs[key], o[key]);
  const caption = `${c} across and ${r} down, ${text('quiltWidth')} × ${text('quiltLength')}.`;
  return (
    <WithFigure
      spec={spec}
      inputs={inputs}
      outputs={o}
      label={`Quilt layout: ${caption}`}
      caption={caption}
    >
      {border > 0 && <path d={rect(x0, y0, qw, ql)} style={{ fill: 'var(--edge)' }} />}
      {border > 0 && (
        <path
          d={`M${x0} ${cy}H${x0 + qw * k}M${x0} ${cy + o.centerLength * k}H${x0 + qw * k}`}
          style={{ stroke: 'var(--muted)', strokeWidth: 0.5 }}
        />
      )}
      <path
        d={rect(cx, cy, o.centerWidth, o.centerLength)}
        style={{ fill: 'var(--wash)', stroke: 'var(--ink)', strokeWidth: 0.75 }}
      />
      <path
        d={blocks}
        style={{
          fill: s > 0 ? 'var(--edge)' : 'var(--wash)',
          stroke: 'var(--muted)',
          strokeWidth: thin ? 0.3 : 0.75,
        }}
      />
      {stones && <path d={stones} style={{ fill: 'var(--muted)' }} />}
      <path
        d={rect(x0, y0, qw, ql)}
        style={{ fill: 'none', stroke: 'var(--ink)', strokeWidth: 1.5 }}
      />
    </WithFigure>
  );
}

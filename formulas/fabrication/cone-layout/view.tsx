import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { Drawing, guide, ink, label } from '../_shared/view';

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const R: number = o.outer;
  const r: number = o.inner;
  const half = (o.sweep * Math.PI) / 360;
  // Apex at the origin, pattern opening upward (negative y on screen).
  const showApex = r < 1.5 * o.slant;
  const bottom = showApex ? Math.max(0, -R + o.blankHeight) : -R + o.blankHeight;
  const tall = R + bottom;
  const k = Math.min(300 / o.blankWidth, 260 / tall);
  const top = 34;
  const cy = top + R * k;
  const at = (rad: number, a: number) =>
    `${180 + rad * k * Math.sin(a)} ${cy - rad * k * Math.cos(a)}`;
  const big = half > Math.PI / 2 ? 1 : 0;
  const [ro, ri] = [R * k, r * k];
  const path = `M${at(R, -half)}A${ro} ${ro} 0 ${big} 1 ${at(R, half)}L${at(r, half)}${
    r > 0 ? `A${ri} ${ri} 0 ${big} 0 ${at(r, -half)}` : ''
  }Z`;
  const text = (name: string) => formatValue(spec.outputs[name], o[name]);
  const h = top + tall * k + 40;
  return (
    <Drawing spec={spec} outputs={o} inputs={inputs} title="Flat pattern" height={Math.ceil(h)}>
      <path d={path} style={{ ...ink, fill: 'var(--wash)', strokeLinejoin: 'round' }} />
      {showApex && r > 0 && <path d={`M${at(r, -half)}L180 ${cy}L${at(r, half)}`} style={guide} />}
      {showApex && <circle cx={180} cy={cy} r={3} style={{ fill: 'var(--ink)' }} />}
      <text x={180} y={20} style={label}>
        R {text('outer')} · {text('sweep')}
      </text>
      <text x={180} y={h - 12} style={label}>
        {r > 0 ? `r ${text('inner')} · slant ${text('slant')}` : `chord ${text('chord')}`}
      </text>
    </Drawing>
  );
}

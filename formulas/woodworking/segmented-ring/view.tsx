import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { EDGE, INK, MUTED, points, ShopView, W, WASH } from '../_shared/shop-figure';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const n: number = inputs.segments;
  const outer = o.acrossCorners / 2;
  const k = 130 / outer;
  const c = W / 2;
  const cy = 140;
  // Corner radii of the inner polygon follow from its edge length.
  const inner = o.innerEdge / 2 / Math.sin(Math.PI / n);
  const at = (r: number, j: number): [number, number] => {
    const a = ((j - 0.5) * 2 * Math.PI) / n - Math.PI / 2;
    return [c + r * k * Math.cos(a), cy + r * k * Math.sin(a)];
  };
  const stroke = n > 48 ? 0.5 : n > 24 ? 0.8 : 1.2;
  const turned = o.insideDiameter !== null;
  const text = (key: string) => formatValue(spec.outputs[key], o[key]);
  return (
    <ShopView
      spec={spec}
      outputs={o}
      height={280}
      label={`Ring of ${n} segments`}
      caption={`${n} segments, each cut at ${text('miter')}.${turned ? ' Dashed circles show the finished ring.' : ''}`}
    >
      {Array.from({ length: n }, (_, j) => (
        <polygon
          key={j}
          points={points([at(outer, j), at(outer, j + 1), at(inner, j + 1), at(inner, j)])}
          style={{ fill: j === 0 ? EDGE : WASH, stroke: INK }}
          strokeWidth={stroke}
          strokeLinejoin="round"
        />
      ))}
      {turned &&
        [inputs.diameter, o.insideDiameter].map((d: number, j) => (
          <circle
            key={j}
            cx={c}
            cy={cy}
            r={(d / 2) * k}
            fill="none"
            style={{ stroke: MUTED }}
            strokeDasharray="4 3"
          />
        ))}
    </ShopView>
  );
}

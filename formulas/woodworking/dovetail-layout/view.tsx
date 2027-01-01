import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { EDGE, INK, points, ShopView, W, WASH } from '../_shared/shop-figure';

type Tail = { start: number; stop: number; neckStart: number; neckStop: number };

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const width: number = inputs.width;
  const depth: number = inputs.depth;
  const rows: Tail[] = o.layout;
  // Keep very wide boards readable and very narrow ones from growing too tall.
  const kx = Math.min(360 / width, 160 / depth);
  const ky = Math.max(kx, 36 / depth);
  const stretched = ky > kx * 1.001;
  const left = (W - width * kx) / 2;
  const top = 10;
  const base = top + depth * ky;
  const foot = base + 40;
  const x = (v: number) => left + v * kx;

  const outline: [number, number][] = [
    [x(0), foot],
    [x(0), base],
  ];
  for (const t of rows)
    outline.push(
      [x(t.neckStart), base],
      [x(t.start), top],
      [x(t.stop), top],
      [x(t.neckStop), base],
    );
  outline.push([x(width), base], [x(width), foot]);

  const stroke = rows.length > 16 ? 0.7 : 1.2;
  const count = rows.length === 1 ? '1 tail' : `${rows.length} tails`;
  return (
    <ShopView
      spec={spec}
      outputs={o}
      height={foot + 10}
      label={`Tail board with ${count}`}
      caption={`Face of the tail board, with pins shaded. Slope ${formatValue(spec.outputs.angle, o.angle)}.${stretched ? ' Tail length is stretched to show the shape.' : ''}`}
    >
      <rect
        x={x(0)}
        y={top}
        width={width * kx}
        height={base - top}
        style={{ fill: EDGE, stroke: INK }}
        strokeWidth={stroke}
      />
      <polygon
        points={points(outline)}
        style={{ fill: WASH, stroke: INK }}
        strokeWidth={stroke}
        strokeLinejoin="round"
      />
    </ShopView>
  );
}

import type { ViewProps } from 'formulast/ui';
import { ACCENT, FILL, Figure, H, INK, Layout, W } from '../_shared/view';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const upright = inputs.shape === 'vertical';
  const full = upright ? inputs.length : inputs.diameter;
  const level = inputs.depth / full;
  const ratio = upright ? Math.min(2, Math.max(0.4, inputs.diameter / inputs.length)) : 1;
  const h = 190;
  const w = Math.min(240, h * ratio);
  const x = (W - w) / 2;
  const top = (H - h) / 2;
  const y = top + h * (1 - level);
  const outline = upright ? (
    <rect x={x} y={top} width={w} height={h} />
  ) : (
    <circle cx={W / 2} cy={H / 2} r={h / 2} />
  );
  return (
    <Layout
      spec={spec}
      outputs={o}
      inputs={inputs}
      note={`${o.filled.toFixed(1)}% full`}
      hide={['filled']}
    >
      <Figure label={`Cross-section of the tank, ${o.filled.toFixed(1)}% full`}>
        <defs>
          <clipPath id="tank">{outline}</clipPath>
        </defs>
        <rect x={0} y={y} width={W} height={H} fill={FILL} clipPath="url(#tank)" />
        <line x1={0} x2={W} y1={y} y2={y} stroke={ACCENT} strokeWidth={2} clipPath="url(#tank)" />
        <g fill="none" stroke={INK} strokeWidth={1.5}>
          {outline}
        </g>
        <text x={W / 2 + w / 2 + 10} y={y + 4}>
          {Number(inputs.depth.toPrecision(4))} {inputs.unit}
        </text>
      </Figure>
    </Layout>
  );
}

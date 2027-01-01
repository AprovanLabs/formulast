import { formatNumber } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

export default function View({ inputs, outputs: o }: ViewProps) {
  const u = inputs.units as string;
  const n = (v: number) => `${formatNumber(v)} ${u}`;
  const stack = o.stack as { plate: number; count: number }[];
  const plates = stack.flatMap((s) => Array.from({ length: Math.min(s.count, 40) }, () => s.plate));
  const top = Math.max(u === 'kg' ? 20 : 45, ...plates);
  const w = Math.min(14, 110 / Math.max(1, plates.length));
  const side = (dir: 1 | -1) =>
    plates.map((p, i) => {
      const h = 30 + 100 * Math.min(1, p / top) ** 0.6;
      const x = dir === 1 ? 270 + i * w : 130 - (i + 1) * w;
      return (
        <rect
          key={`${dir}${i}`}
          x={x + 0.5}
          y={70 - h / 2}
          width={Math.max(0.5, w - 1.5)}
          height={h}
          fill={i % 2 ? '#52525b' : '#18181b'}
        />
      );
    });
  return (
    <>
      <Headline
        label="Plates on each side"
        value={
          <span data-output="perSide" data-long={o.perSide.length > 18 || undefined}>
            {o.perSide}
          </span>
        }
      />
      <svg
        viewBox="0 0 400 140"
        role="img"
        aria-label={`Barbell loaded with ${o.perSide}`}
        style={{ width: '100%', maxHeight: 160 }}
      >
        <rect x={5} y={66} width={390} height={8} fill="#a1a1aa" />
        <rect x={130} y={58} width={6} height={24} fill="#71717a" />
        <rect x={264} y={58} width={6} height={24} fill="#71717a" />
        {side(1)}
        {side(-1)}
      </svg>
      <Figures
        items={[
          { label: 'Total on the bar', value: <span data-output="loaded">{n(o.loaded)}</span> },
          { label: 'Bar and collars', value: n(o.barWeight) },
          ...(o.shortBy > 0 ? [{ label: 'Short of target', value: n(o.shortBy) }] : []),
        ]}
      />
    </>
  );
}

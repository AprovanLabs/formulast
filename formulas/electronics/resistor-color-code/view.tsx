import { Figures, Headline, type ViewProps } from 'formulast/ui';
import { si } from '../_shared/parts';
import { SWATCH } from './bands';

export default function View({ outputs: o }: ViewProps) {
  const colors: string[] = o.colors.map((c: string) => c.toLowerCase());
  const n = colors.length;
  const gapAt = n >= 4 ? (n === 4 ? 3 : 4) : n;
  const x = (i: number) => 112 + i * (n === 6 ? 28 : 32) + (i >= gapAt ? 22 : 0);
  const items = [
    { label: 'Lowest in tolerance', value: si(o.lowest, 'Ω') },
    { label: 'Highest in tolerance', value: si(o.highest, 'Ω') },
  ];
  if (o.drift !== null) items.push({ label: 'Temperature coefficient', value: `${o.drift} ppm/K` });
  return (
    <>
      <Headline label="Resistance" value={<span data-output="value">{o.value}</span>} />
      <svg
        viewBox="0 0 400 110"
        role="img"
        aria-label={`Bands: ${o.colors.join(', ')}`}
        style={{ width: '100%', maxWidth: 480 }}
      >
        <line x1="10" x2="390" y1="55" y2="55" stroke="#a1a1aa" strokeWidth="5" />
        <rect x="80" y="15" width="240" height="80" rx="14" fill="#ead9b8" stroke="#a1a1aa" />
        {colors.map((c, i) => (
          <rect
            key={i}
            x={x(i)}
            y="15"
            width="18"
            height="80"
            fill={SWATCH[c]}
            stroke="#00000033"
          />
        ))}
      </svg>
      <Figures items={items} />
    </>
  );
}

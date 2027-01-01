import type { ViewProps } from 'formulast/ui';

export default function View({ inputs: i, standard }: ViewProps) {
  const dims = (s: string, a: number, b: number | null) => ({
    round: s === 'round',
    w: s === 'rect' ? Math.max(a, b ?? a) : a,
    h: s === 'rect' ? Math.min(a, b ?? a) : a,
  });
  const pans = [
    { ...dims(i.fromShape, i.fromSize, i.fromOther), name: 'Recipe pan', fill: '#f4f4f5' },
    { ...dims(i.toShape, i.toSize, i.toOther), name: 'Your pan', fill: '#d4d4d8' },
  ];
  const k = 120 / Math.max(...pans.flatMap((p) => [p.w, p.h]));
  return (
    <>
      {standard}
      <svg
        viewBox="0 0 320 160"
        role="img"
        aria-label="Both pans drawn to the same scale"
        style={{ width: '100%', maxWidth: 360 }}
      >
        {pans.map((p, n) => {
          const cx = 80 + n * 160;
          const style = { fill: p.fill, stroke: '#18181b', strokeWidth: 1.5 };
          return (
            <g key={p.name}>
              {p.round ? (
                <circle cx={cx} cy={68} r={(p.w * k) / 2} {...style} />
              ) : (
                <rect
                  x={cx - (p.w * k) / 2}
                  y={68 - (p.h * k) / 2}
                  width={p.w * k}
                  height={p.h * k}
                  {...style}
                />
              )}
              <text x={cx} y={150} textAnchor="middle" fontSize={13} fill="#52525b">
                {p.name}
              </text>
            </g>
          );
        })}
      </svg>
    </>
  );
}

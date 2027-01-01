import { Note, type ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';
import { layout } from './formula';

export default function View({ inputs: i, outputs, spec }: ViewProps) {
  const k = i.units === 'metric' ? 100 : 12;
  const L = i.length * k;
  const W = i.width * k;
  const staggered = i.pattern === 'staggered';
  const l = layout(L, W, i.spacing, i.rowSpacing ?? i.spacing, staggered, i.edgeMargin);
  const s = Math.min(400 / L, 260 / W);
  const used =
    (l.full - 1) * i.spacing +
    (staggered && l.rows > 1 ? i.spacing / 2 - (l.full - l.short) * i.spacing : 0);
  const x0 = (L - used) / 2;
  const y0 = (W - (l.rows - 1) * l.pitch) / 2;
  const r = Math.max(1.5, Math.min(10, Math.min(i.spacing, l.pitch) * s * 0.3));
  const dots = [];
  if (l.total <= 600)
    for (let row = 0; row < l.rows; row++) {
      const off = staggered && row % 2 === 1;
      for (let c = 0; c < (off ? l.short : l.full); c++)
        dots.push(
          <circle
            key={`${row}-${c}`}
            cx={10 + (x0 + (c + (off ? 0.5 : 0)) * i.spacing) * s}
            cy={10 + (y0 + row * l.pitch) * s}
            r={r}
            fill="#52525b"
          />,
        );
    }
  return (
    <>
      <Shown spec={spec} outputs={outputs} />
      {dots.length ? (
        <svg
          viewBox={`0 0 ${L * s + 20} ${W * s + 20}`}
          role="img"
          aria-label={`Plan of ${l.total} plants in ${l.rows} rows`}
          style={{ width: '100%', maxWidth: L * s + 20 }}
        >
          <rect x={10} y={10} width={L * s} height={W * s} fill="#f4f4f5" stroke="#18181b" />
          {dots}
        </svg>
      ) : (
        <Note>Too many plants to draw.</Note>
      )}
    </>
  );
}

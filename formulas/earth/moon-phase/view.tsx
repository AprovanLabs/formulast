import { addDays } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { Figured, GREY, INK } from '../_shared/figure';

export default function View({ inputs, outputs: o, spec, set }: ViewProps) {
  const k = o.illuminated / 100;
  const waxing = o.cycle < 0.5;
  const R = 80;
  const rx = Math.abs(1 - 2 * k) * R;
  // Lit limb on the right, then back along the terminator.
  const d = `M0 ${-R} A${R} ${R} 0 0 1 0 ${R} A${rx} ${R} 0 0 ${k > 0.5 ? 1 : 0} 0 ${-R}Z`;
  const step = (n: number, text: string) => (
    <button type="button" className="fx-link" onClick={() => set('date', addDays(inputs.date, n))}>
      {text}
    </button>
  );
  return (
    <Figured
      outputs={o}
      spec={spec}
      hide={['cycle']}
      box="-120 -90 240 200"
      width={260}
      label={`${o.phase}, ${Math.round(o.illuminated)}% lit`}
      after={
        <div style={{ display: 'flex', gap: 20, justifyContent: 'center' }}>
          {step(-1, '← Previous day')}
          {step(1, 'Next day →')}
        </div>
      }
    >
      <circle r={R} fill={INK} stroke={GREY} />
      <path d={d} fill="#f4f1e6" transform={waxing ? undefined : 'scale(-1 1)'} />
      <circle r={R} fill="none" stroke={GREY} />
      <text y={104} textAnchor="middle">
        As seen from the Northern Hemisphere
      </text>
    </Figured>
  );
}

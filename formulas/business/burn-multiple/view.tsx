import { clamp } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { INK, MUTED, Summary, show } from '../_shared/view';

const BANDS = [
  [0, 1, 'Amazing', '#d4d4d8'],
  [1, 1.5, 'Great', '#e4e4e7'],
  [1.5, 2, 'Good', '#d4d4d8'],
  [2, 3, 'Suspect', '#e4e4e7'],
  [3, 4, 'Bad', '#d4d4d8'],
] as const;

export default function View(view: ViewProps) {
  const m = view.outputs.multiple;
  if (m === null) return <Summary view={view} head="rating" />;
  return (
    <Summary view={view} hide={['rating']} note={show(view, 'rating')}>
      <div role="img" aria-label={`Burn multiple ${m.toFixed(2)} on a scale from 0 to 4`}>
        <div style={{ position: 'relative', display: 'flex', height: 10, marginTop: 6 }}>
          {BANDS.map(([a, b, , color]) => (
            <span key={a} style={{ width: `${(b - a) * 25}%`, background: color }} />
          ))}
          <span
            style={{
              position: 'absolute',
              left: `${clamp(m, 0, 4) * 25}%`,
              top: -5,
              width: 3,
              height: 20,
              marginLeft: -1.5,
              background: INK,
            }}
          />
        </div>
        <div style={{ display: 'flex', fontSize: 11, color: MUTED, marginTop: 8 }}>
          {BANDS.map(([a, b, name]) => (
            <span
              key={a}
              style={{ width: `${(b - a) * 25}%`, textAlign: 'center', overflow: 'hidden' }}
            >
              {name}
              <br />
              {a === 3 ? '3+' : `<${b}`}
            </span>
          ))}
        </div>
      </div>
    </Summary>
  );
}

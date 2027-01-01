import { clamp } from 'formulast';
import type { ViewProps } from 'formulast/ui';

const BANDS = [
  [0.3, 0.4, '< 0.4', '#e4e4e7'],
  [0.4, 0.5, 'Healthy', '#a1a1aa'],
  [0.5, 0.6, 'Increased', '#d4d4d8'],
  [0.6, 0.7, 'High', '#e4e4e7'],
] as const;
const at = (v: number) => ((clamp(v, 0.3, 0.7) - 0.3) / 0.4) * 100;

export default function View({ outputs, standard }: ViewProps) {
  return (
    <>
      {standard}
      <div role="img" aria-label={`Ratio ${outputs.ratio.toFixed(2)} on a scale from 0.3 to 0.7`}>
        <div style={{ position: 'relative', display: 'flex', height: 10, marginTop: 8 }}>
          {BANDS.map(([a, , , color]) => (
            <span key={a} style={{ width: '25%', background: color }} />
          ))}
          <span
            style={{
              position: 'absolute',
              left: `${at(outputs.ratio)}%`,
              top: -5,
              width: 3,
              height: 20,
              marginLeft: -1.5,
              background: '#18181b',
            }}
          />
        </div>
        <div style={{ display: 'flex', fontSize: 12, color: '#6b6b74', marginTop: 8 }}>
          {BANDS.map(([a, , name]) => (
            <span key={a} style={{ width: '25%', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {name}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

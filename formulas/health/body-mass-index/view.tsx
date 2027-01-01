import { clamp } from 'formulast';
import { Results, type ViewProps } from 'formulast/ui';

const BANDS = [
  [15, 18.5, 'Under', '#d4d4d8'],
  [18.5, 25, 'Healthy', '#a1a1aa'],
  [25, 30, 'Over', '#d4d4d8'],
  [30, 40, 'Obesity', '#e4e4e7'],
] as const;
const at = (v: number) => ((clamp(v, 15, 40) - 15) / 25) * 100;

export default function View({ outputs, spec }: ViewProps) {
  return (
    <>
      <Results spec={spec} outputs={outputs} />
      <div role="img" aria-label={`BMI ${outputs.bmi.toFixed(1)} on a scale from 15 to 40`}>
        <div style={{ position: 'relative', display: 'flex', height: 10, marginTop: 8 }}>
          {BANDS.map(([a, b, , color]) => (
            <span key={a} style={{ width: `${at(b) - at(a)}%`, background: color }} />
          ))}
          <span
            style={{
              position: 'absolute',
              left: `${at(outputs.bmi)}%`,
              top: -5,
              width: 3,
              height: 20,
              marginLeft: -1.5,
              background: '#18181b',
            }}
          />
        </div>
        <div style={{ display: 'flex', fontSize: 12, color: '#6b6b74', marginTop: 8 }}>
          {BANDS.map(([a, b, name]) => (
            <span
              key={a}
              style={{ width: `${at(b) - at(a)}%`, overflow: 'hidden', whiteSpace: 'nowrap' }}
            >
              {name}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

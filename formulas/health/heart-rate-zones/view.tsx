import { formatValue } from 'formulast';
import { Figures, Headline, type ViewProps } from 'formulast/ui';

const INKS = ['#d4d4d8', '#a1a1aa', '#71717a', '#3f3f46', '#18181b'];

export default function View({ outputs: o, spec }: ViewProps) {
  const zones = o.zones as {
    zone: string;
    effort: string;
    intensity: string;
    low: number;
    high: number;
  }[];
  const lo = zones[0].low;
  const span = Math.max(1, zones[zones.length - 1].high - lo);
  return (
    <>
      <Headline
        label={spec.outputs.zoneTwo.label}
        value={<span data-output="zoneTwo">{o.zoneTwo}</span>}
      />
      <Figures
        items={['maxRate', 'method'].map((k) => ({
          label: spec.outputs[k].label,
          value: <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>,
        }))}
      />
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {zones.map((z, i) => (
          <li key={z.zone} style={{ fontVariantNumeric: 'tabular-nums' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 14 }}>
              <span>
                <strong style={{ fontWeight: 600 }}>Zone {z.zone}</strong> {z.effort}{' '}
                <span style={{ color: '#71717a' }}>{z.intensity}</span>
              </span>
              <span style={{ whiteSpace: 'nowrap' }}>
                {z.low}–{z.high} bpm
              </span>
            </div>
            <div style={{ position: 'relative', height: 8, marginTop: 4, background: '#f4f4f5' }}>
              <span
                style={{
                  position: 'absolute',
                  left: `${((z.low - lo) / span) * 100}%`,
                  width: `${((z.high - z.low) / span) * 100}%`,
                  height: 8,
                  background: INKS[i],
                }}
              />
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

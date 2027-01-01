import { formatValue } from 'formulast';
import type { ViewProps } from 'formulast/ui';
import { Summary } from '../_shared/split';

function Meter({ used, target, label }: { used: number; target: number; label: string }) {
  return (
    <div
      role="img"
      aria-label={`${label}: ${used.toFixed(1)}% used`}
      style={{ position: 'relative', height: 12, background: '#ececee', flex: 1 }}
    >
      <div
        style={{
          width: `${Math.min(100, used)}%`,
          height: '100%',
          background: used > target ? '#b4532a' : '#18181b',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `calc(${target}% - 1px)`,
          top: -4,
          bottom: -4,
          width: 2,
          background: '#2563a8',
        }}
      />
    </div>
  );
}

export default function View({ inputs, outputs: o, spec }: ViewProps) {
  const cols = spec.outputs.perCard.columns!;
  return (
    <>
      <Summary spec={spec} outputs={o} />
      <section className="fx-section">
        <h3>By card</h3>
        <p className="fx-help" style={{ margin: '0 0 12px' }}>
          The blue mark is your {inputs.target}% target.
        </p>
        {o.perCard.map((c: any, i: number) => (
          <div key={i} style={{ marginBottom: 14 }}>
            <div
              style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}
            >
              <span style={{ overflowWrap: 'anywhere' }}>{c.name}</span>
              <strong>{formatValue(cols.used, c.used)}</strong>
            </div>
            <Meter used={c.used} target={inputs.target} label={c.name} />
            {c.toTarget > 0 && (
              <div className="fx-help" style={{ marginTop: 6 }}>
                Pay {formatValue(cols.toTarget, c.toTarget)} to reach the target
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}

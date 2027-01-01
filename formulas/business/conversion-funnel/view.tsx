import { formatValue } from 'formulast';
import { Section, type ViewProps } from 'formulast/ui';
import { INK, MUTED, RUST, Summary, WASH } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec } = view;
  const c = spec.outputs.steps.columns!;
  const worst = o.steps.findIndex(
    (s: any, i: number) =>
      i > 0 && o.steps[i - 1].reached > 0 && Math.abs(s.step - o.weakestRate) < 1e-9,
  );
  return (
    <Summary view={view}>
      <Section title="Funnel">
        {o.steps.map((s: any, i: number) => (
          <div key={i} style={{ fontSize: 14 }}>
            {i > 0 && (
              <div
                style={{ fontSize: 13, color: i === worst ? RUST : MUTED, padding: '8px 0 6px' }}
              >
                ↓ {formatValue(c.step, s.step)} continue · {formatValue(c.lost, s.lost)} lost
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span style={{ overflowWrap: 'anywhere' }}>{s.stage}</span>
              <span style={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {formatValue(c.reached, s.reached)}{' '}
                <span style={{ color: MUTED }}>({formatValue(c.ofFirst, s.ofFirst)})</span>
              </span>
            </div>
            <div style={{ background: WASH, height: 14, marginTop: 4 }} aria-hidden="true">
              <div
                style={{
                  width: `${s.ofFirst}%`,
                  minWidth: s.reached > 0 ? 2 : 0,
                  height: '100%',
                  background: INK,
                }}
              />
            </div>
          </div>
        ))}
      </Section>
    </Summary>
  );
}

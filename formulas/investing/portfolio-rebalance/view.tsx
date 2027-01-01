import { formatValue } from 'formulast';
import { Section, type ViewProps } from 'formulast/ui';
import { BLUE, INK, MUTED, RUST, Stack, Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec, inputs, set } = view;
  const cols = spec.outputs.trades.columns!;
  const other = inputs.mode === 'full' ? 'buyOnly' : 'full';
  return (
    <Summary view={view}>
      <Section title="Trades">
        <p style={{ margin: '0 0 12px', fontSize: 13, color: MUTED }}>
          Bars show today’s weight. The tick marks the target.
        </p>
        <Stack>
          {o.trades.map((t: any, i: number) => (
            <div key={i} style={{ fontSize: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ overflowWrap: 'anywhere' }}>{t.name}</span>
                <strong
                  style={{
                    whiteSpace: 'nowrap',
                    fontWeight: 600,
                    color: t.trade < -0.005 ? RUST : t.trade > 0.005 ? BLUE : MUTED,
                  }}
                >
                  {Math.abs(t.trade) < 0.005
                    ? 'Hold'
                    : `${t.trade > 0 ? 'Buy' : 'Sell'} ${formatValue(cols.trade, Math.abs(t.trade))}`}
                </strong>
              </div>
              <div
                style={{ position: 'relative', background: '#ececee', height: 10, margin: '6px 0' }}
                aria-hidden="true"
              >
                <div style={{ width: `${t.before}%`, height: '100%', background: '#a1a1aa' }} />
                <div
                  style={{
                    position: 'absolute',
                    left: `calc(${t.goal}% - 1px)`,
                    top: -4,
                    width: 2,
                    height: 18,
                    background: INK,
                  }}
                />
              </div>
              <div style={{ fontSize: 13, color: MUTED }}>
                {formatValue(cols.before, t.before)} now → {formatValue(cols.after, t.after)} after
                · target {formatValue(cols.goal, t.goal)}
              </div>
            </div>
          ))}
        </Stack>
        {(other === 'full' || inputs.cash > 0) && (
          <button
            type="button"
            className="fx-link"
            style={{ marginTop: 8 }}
            onClick={() => set('mode', other)}
          >
            {other === 'full' ? 'Switch to buying and selling' : 'Switch to buying only'}
          </button>
        )}
      </Section>
    </Summary>
  );
}

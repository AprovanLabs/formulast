import { formatValue } from 'formulast';
import { Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary, usd } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  const cols = spec.outputs.slices.columns!;
  const used = o.slices.filter((s: any) => s.income > 0);
  const most = Math.max(1, ...used.map((s: any) => s.income));
  return (
    <>
      <Summary spec={spec} outputs={o} />
      <Split
        title="Where the income goes"
        parts={[
          ['Kept', o.afterTax],
          ['Tax', o.tax],
        ]}
      />
      {used.length > 0 && (
        <Section title="Income in each bracket">
          {used.map((s: any) => (
            <div
              key={s.from}
              style={{
                display: 'grid',
                gridTemplateColumns: '4em 1fr 7.5em',
                gap: 10,
                alignItems: 'center',
                marginBottom: 8,
                fontSize: 14,
              }}
            >
              <strong>{formatValue({ ...cols.rate, decimals: undefined }, s.rate)}</strong>
              <div title={`${usd(s.income)} taxed`} style={{ background: '#ececee', height: 14 }}>
                <div
                  style={{
                    width: `${(s.income / most) * 100}%`,
                    height: '100%',
                    background: '#a1a1aa',
                    position: 'relative',
                  }}
                >
                  <div style={{ width: `${s.rate}%`, height: '100%', background: '#18181b' }} />
                </div>
              </div>
              <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {usd(s.tax)}
              </span>
            </div>
          ))}
          <p className="fx-help" style={{ margin: 0 }}>
            Each bar is the income in that bracket. The dark part is the tax on it.
          </p>
        </Section>
      )}
      <details className="fx-more">
        <summary>Show tax by bracket</summary>
        <Table columns={cols} rows={o.slices} />
      </details>
    </>
  );
}

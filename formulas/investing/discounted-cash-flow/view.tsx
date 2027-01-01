import { formatNumber, formatValue } from 'formulast';
import { Chart, Section, Shares, Table, type ViewProps } from 'formulast/ui';
import { Summary, show } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec, inputs } = view;
  const cols = spec.outputs.sensitivity.columns!;
  const grid: [string, number][] = [
    ['lower', -0.5],
    ['base', 0],
    ['higher', 0.5],
  ];
  const cell = {
    padding: '6px 8px',
    textAlign: 'right' as const,
    fontVariantNumeric: 'tabular-nums',
    borderBottom: '1px solid #e4e4e7',
  };
  const pc = (v: number) => `${formatNumber(v, { decimals: 2 })}%`;
  return (
    <>
      <Summary
        view={view}
        hide={['upside', 'note', 'forecastValue', 'terminalValue', 'terminalShare']}
        note={
          [o.upside === null ? null : `${show(view, 'upside')} versus the current price`, o.note]
            .filter(Boolean)
            .join('. ') || undefined
        }
      >
        <Section title="Where the value comes from">
          <Shares
            format={(v) => formatValue({ ...spec.outputs.enterprise, decimals: 0 }, v)}
            parts={[
              { label: 'Forecast years', value: o.forecastValue },
              { label: 'Terminal value', value: o.terminalValue },
            ]}
          />
        </Section>
      </Summary>
      {o.sensitivity.length > 0 && (
        <Section title="Value per share under other assumptions">
          <div className="fx-scroll">
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>
                    Discount ↓ Terminal →
                  </th>
                  {grid.map(([k, d]) => (
                    <th key={k} style={{ ...cell, fontWeight: 500 }}>
                      {pc(inputs.terminal + d)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {o.sensitivity.map((r: any) => (
                  <tr key={r.rate}>
                    <th style={{ ...cell, textAlign: 'left', fontWeight: 500 }}>{pc(r.rate)}</th>
                    {grid.map(([k, d]) => {
                      const mid = d === 0 && Math.abs(r.rate - inputs.discount) < 1e-9;
                      return (
                        <td
                          key={k}
                          style={{
                            ...cell,
                            background: mid ? '#18181b' : undefined,
                            color: mid ? '#fff' : undefined,
                          }}
                        >
                          {formatValue(cols[k], r[k])}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
      <Section title={spec.chart!.title}>
        <Chart chart={spec.chart!} columns={spec.outputs.forecast.columns!} rows={o.forecast} />
      </Section>
      <details className="fx-more">
        <summary>Show forecast</summary>
        <Table columns={spec.outputs.forecast.columns!} rows={o.forecast} />
      </details>
    </>
  );
}

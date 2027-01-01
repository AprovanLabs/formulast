import { formatValue } from 'formulast';
import { Figures, Headline, Section, Shares, Table, type ViewProps } from 'formulast/ui';

export default function View({ outputs: o, spec }: ViewProps) {
  const money = (v: number) => formatValue(spec.outputs.assets, v);
  return (
    <>
      <Headline
        label="Owners’ equity"
        value={<span data-output="equity">{money(o.equity)}</span>}
      />
      <Figures
        items={[
          { label: 'Total assets', value: money(o.assets) },
          { label: 'Total liabilities', value: money(o.liabilities) },
          {
            label: 'Liabilities to equity',
            value: formatValue(spec.outputs.debtToEquity, o.debtToEquity),
          },
        ]}
      />
      {o.equity > 0 && (
        <Section title="How the assets are funded">
          <Shares
            format={money}
            parts={[
              { label: 'Liabilities', value: o.liabilities },
              { label: 'Equity', value: o.equity },
            ]}
          />
        </Section>
      )}
      <Section title="Statement">
        <Table columns={spec.outputs.statement.columns!} rows={o.statement} />
      </Section>
    </>
  );
}

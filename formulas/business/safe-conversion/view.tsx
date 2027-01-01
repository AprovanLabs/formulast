import { formatNumber } from 'formulast';
import { Section, Shares, Table, type ViewProps } from 'formulast/ui';
import { Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec, inputs } = view;
  return (
    <>
      <Summary view={view} hide={['existingShare', 'investorShare']}>
        <Section title="Ownership after the round">
          <Shares
            format={(v) => `${formatNumber((v / 100) * o.total, { decimals: 0 })} shares`}
            parts={[
              { label: 'Existing holders', value: o.existingShare },
              { label: 'SAFE holders', value: o.safeShare },
              { label: 'New investors', value: o.investorShare },
              { label: 'New option pool', value: inputs.pool },
            ]}
          />
        </Section>
      </Summary>
      <Section title="Conversions">
        <Table columns={spec.outputs.conversions.columns!} rows={o.conversions} />
      </Section>
    </>
  );
}

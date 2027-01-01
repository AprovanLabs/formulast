import { Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Summary spec={spec} outputs={o} hide={['fees', 'prepaids']} />
      <Split
        title="Where closing costs go"
        parts={[
          ['Fees and taxes', o.fees],
          ['Prepaids and escrow', o.prepaids],
        ]}
      />
      {o.items.length > 0 && (
        <Section title="Itemized costs">
          <Table columns={spec.outputs.items.columns!} rows={o.items} />
        </Section>
      )}
    </>
  );
}

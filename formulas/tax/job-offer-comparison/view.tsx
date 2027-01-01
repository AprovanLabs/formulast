import { Section, Table, type ViewProps } from 'formulast/ui';
import { Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Summary spec={spec} outputs={o} hide={['valueA', 'valueB', 'hourlyA', 'hourlyB']} />
      <Section title="Side by side">
        <Table columns={spec.outputs.comparison.columns!} rows={o.comparison} />
      </Section>
    </>
  );
}

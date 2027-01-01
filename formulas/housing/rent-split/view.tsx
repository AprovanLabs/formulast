import { Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Summary spec={spec} outputs={o} />
      <Split title="How the rent divides" parts={o.shares.map((s: any) => [s.name, s.pays])} />
      <Section title="Each room’s share">
        <Table columns={spec.outputs.shares.columns!} rows={o.shares} />
      </Section>
    </>
  );
}

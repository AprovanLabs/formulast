import { Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  const of = (g: string): [string, number][] =>
    o.breakdown.filter((r: any) => r.group === g).map((r: any) => [r.item, r.value]);
  return (
    <>
      <Summary spec={spec} outputs={o} />
      <Split title="What you own" parts={of('Asset')} />
      <Split title="What you owe" parts={of('Liability')} />
      {o.breakdown.length > 0 && (
        <Section title="Breakdown">
          <Table columns={spec.outputs.breakdown.columns!} rows={o.breakdown} />
        </Section>
      )}
    </>
  );
}

import { Chart, Section, Table, type ViewProps } from 'formulast/ui';
import { Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  const cols = spec.outputs.order.columns!;
  return (
    <>
      <Summary spec={spec} outputs={o} hide={o.saved >= 0 ? ['verdict'] : []} />
      <Section title={spec.chart!.title}>
        <Chart chart={spec.chart!} columns={cols} rows={o.order} />
        <div style={{ marginTop: 16 }}>
          <Table columns={cols} rows={o.order} />
        </div>
      </Section>
    </>
  );
}

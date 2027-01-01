import { Chart, Section, Table, type ViewProps } from 'formulast/ui';
import { Split, Summary } from '../_shared/split';

export default function View({ outputs: o, spec }: ViewProps) {
  const cols = spec.outputs.schedule.columns!;
  return (
    <>
      <Summary
        spec={spec}
        outputs={o}
        hide={[
          'principalInterest',
          'taxMonthly',
          'insuranceMonthly',
          'hoaMonthly',
          'pmi',
          ...(o.pmi ? [] : ['pmiEnds']),
        ]}
      />
      <Split
        title="What makes up the payment"
        parts={[
          ['Principal and interest', o.principalInterest],
          ['Property tax', o.taxMonthly],
          ['Home insurance', o.insuranceMonthly],
          ['HOA dues', o.hoaMonthly],
          ['Mortgage insurance', o.pmi],
        ]}
      />
      <Section title={spec.chart!.title}>
        <Chart chart={spec.chart!} columns={cols} rows={o.schedule} />
      </Section>
      <details className="fx-more">
        <summary>Show yearly schedule</summary>
        <Table columns={cols} rows={o.schedule} />
      </details>
    </>
  );
}

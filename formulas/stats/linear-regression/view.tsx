import { formatNumber } from 'formulast';
import { Table, type ViewProps } from 'formulast/ui';
import { Layout, Scatter } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  const eq = `y = ${formatNumber(o.slope)}x ${o.intercept < 0 ? '−' : '+'} ${formatNumber(Math.abs(o.intercept))}`;
  return (
    <Layout
      spec={spec}
      outputs={o}
      note={eq}
      after={
        <details className="fx-more">
          <summary>Show fitted values</summary>
          <Table columns={spec.outputs.fitted.columns!} rows={o.fitted} />
        </details>
      }
    >
      <Scatter
        points={o.fitted}
        fit={(x) => o.intercept + o.slope * x}
        label={`Scatter plot with fitted line ${eq}`}
      />
    </Layout>
  );
}

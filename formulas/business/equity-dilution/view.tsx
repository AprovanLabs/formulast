import { formatValue } from 'formulast';
import { Section, Shares, Table, type ViewProps } from 'formulast/ui';
import { Summary, show } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec } = view;
  const c = spec.outputs.capTable.columns!;
  return (
    <>
      <Summary view={view} hide={['before']} note={`Down from ${show(view, 'before')}`}>
        <Section title="Ownership after the round">
          <Shares
            format={(v) => `${formatValue(c.count, v)} shares`}
            parts={o.capTable.map((r: any) => ({ label: r.holder, value: r.count }))}
          />
        </Section>
      </Summary>
      <details className="fx-more">
        <summary>Show cap table</summary>
        <Table columns={c} rows={o.capTable} />
      </details>
    </>
  );
}

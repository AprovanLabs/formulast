import { formatValue } from 'formulast';
import { Section, Table, type ViewProps } from 'formulast/ui';
import { Bar, Stack, Summary } from '../_shared/view';

export default function View(view: ViewProps) {
  const { outputs: o, spec } = view;
  const c = spec.outputs.parts.columns!;
  return (
    <>
      <Summary view={view}>
        <Section title="What each source adds">
          <Stack>
            {o.parts.map((p: any) => (
              <Bar
                key={p.source}
                label={`${p.source} (${formatValue(c.weight, p.weight)} of capital)`}
                value={formatValue(c.adds, p.adds)}
                share={o.wacc > 0 ? p.adds / o.wacc : 0}
              />
            ))}
          </Stack>
        </Section>
      </Summary>
      <details className="fx-more">
        <summary>Show contribution table</summary>
        <Table columns={c} rows={o.parts} />
      </details>
    </>
  );
}

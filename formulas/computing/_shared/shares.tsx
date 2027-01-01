import { formatValue } from 'formulast';
import { Figures, Headline, Section, Shares, Table, type ViewProps } from 'formulast/ui';

/** Standard figures with a bar showing how a total splits, placed under the headline. */
export function SplitView({
  props: { outputs, spec },
  title,
  parts,
  table,
}: {
  props: ViewProps;
  title: string;
  parts: [string, string][];
  table?: string;
}) {
  const keys = Object.keys(spec.outputs).filter((k) => spec.outputs[k].kind !== 'table');
  const show = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  const unit = spec.outputs[parts[0][0]];
  const inBar = new Set(parts.map(([k]) => k).filter((k) => outputs[k] > 0));
  return (
    <>
      <Headline
        label={spec.outputs[keys[0]].label}
        value={
          <span data-output={keys[0]} data-long={show(keys[0]).length > 18 || undefined}>
            {show(keys[0])}
          </span>
        }
      />
      {inBar.size > 0 && (
        <Section title={title}>
          <Shares
            format={(v) => formatValue(unit, v)}
            parts={parts.map(([k, label]) => ({ label, value: outputs[k] }))}
          />
        </Section>
      )}
      <Figures
        items={keys
          .slice(1)
          .filter((k) => outputs[k] !== null && !inBar.has(k))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{show(k)}</span>,
          }))}
      />
      {table && (
        <Section title={spec.outputs[table].label}>
          <Table columns={spec.outputs[table].columns!} rows={outputs[table]} />
        </Section>
      )}
    </>
  );
}

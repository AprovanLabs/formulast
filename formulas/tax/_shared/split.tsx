import { formatValue, isScalar, type Values } from 'formulast';
import { Results, Section, Shares, type ViewProps } from 'formulast/ui';

export const usd = (v: number) => formatValue({ kind: 'number', format: 'money', label: '' }, v);

/** The standard headline and figures, leaving out the named outputs. */
export function Summary({
  spec,
  outputs,
  hide = [],
}: {
  spec: ViewProps['spec'];
  outputs: Values;
  hide?: string[];
}) {
  const shown = Object.fromEntries(
    Object.entries(spec.outputs).filter(([k, s]) => isScalar(s) && !hide.includes(k)),
  );
  return <Results spec={{ ...spec, outputs: shown, chart: undefined }} outputs={outputs} />;
}

/** A titled bar of money shares. */
export function Split({ title, parts }: { title: string; parts: [string, number][] }) {
  if (!parts.some(([, v]) => v > 0)) return null;
  return (
    <Section title={title}>
      <Shares parts={parts.map(([label, value]) => ({ label, value }))} format={usd} />
    </Section>
  );
}

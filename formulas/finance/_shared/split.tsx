import { formatValue, isScalar, type Values } from 'formulast';
import { Figures, Headline, Section, Shares, type ViewProps } from 'formulast/ui';

export const usd = (v: number) => formatValue({ kind: 'number', format: 'money', label: '' }, v);

/** The standard headline and figures, leaving out the named outputs and empty ones. */
export function Summary({
  spec,
  outputs,
  hide = [],
}: {
  spec: ViewProps['spec'];
  outputs: Values;
  hide?: string[];
}) {
  const keys = Object.keys(spec.outputs).filter(
    (k) => isScalar(spec.outputs[k]) && !hide.includes(k),
  );
  const [head, ...rest] = keys;
  const show = (k: string) => {
    const text = formatValue(spec.outputs[k], outputs[k]);
    return (
      <span data-output={k} data-long={(k === head && text.length > 18) || undefined}>
        {text}
      </span>
    );
  };
  return (
    <>
      <Headline
        label={spec.outputs[head].label}
        value={show(head)}
        note={spec.outputs[head].help}
      />
      <Figures
        items={rest
          .filter((k) => outputs[k] !== null)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: show(k),
          }))}
      />
    </>
  );
}

/** A titled bar of money shares. */
export function Split({ title, parts }: { title: string; parts: [string, number][] }) {
  if (!parts.some(([, v]) => v > 0)) return null;
  return (
    <Section title={title}>
      <Shares format={usd} parts={parts.map(([label, value]) => ({ label, value }))} />
    </Section>
  );
}

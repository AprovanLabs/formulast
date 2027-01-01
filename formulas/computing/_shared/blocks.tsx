import { formatValue, isScalar } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';

/** Standard figures with a list of network blocks shown one per line. */
export function BlocksView({ props: { outputs, spec }, list }: { props: ViewProps; list: string }) {
  const keys = Object.keys(spec.outputs).filter((k) => isScalar(spec.outputs[k]));
  const show = (k: string) => formatValue(spec.outputs[k], outputs[k]);
  const head = show(keys[0]);
  const items: string[] = outputs[list];
  return (
    <>
      <Headline
        label={spec.outputs[keys[0]].label}
        value={
          <span data-output={keys[0]} data-long={head.length > 18 || undefined}>
            {head}
          </span>
        }
      />
      <Figures
        items={keys
          .slice(1)
          .filter((k) => outputs[k] !== null)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{show(k)}</span>,
          }))}
      />
      {items.length > 0 && (
        <Section title={spec.outputs[list].label}>
          <div
            data-output={list}
            className="fx-mono"
            style={{
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
              background: '#f7f7f8',
              border: '1px solid #e4e4e7',
              padding: '10px 14px',
              fontSize: 13,
              maxHeight: 320,
              overflowY: 'auto',
            }}
          >
            {items.join('\n')}
          </div>
        </Section>
      )}
    </>
  );
}

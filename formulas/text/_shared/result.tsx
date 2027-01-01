import { formatValue, isScalar } from 'formulast';
import { Figures, Section, Table, type ViewProps } from 'formulast/ui';

/** Shows a text result in a readable block that keeps line breaks, with the rest below. */
export function TextResult({
  props: { outputs, spec },
  name,
  mono = true,
  action,
  hide = [],
}: {
  props: ViewProps;
  name: string;
  mono?: boolean;
  /** Feeds the result back in as the `input` field. */
  action?: { label: string; run: () => void };
  hide?: string[];
}) {
  const keys = Object.keys(spec.outputs).filter((k) => k !== name && !hide.includes(k));
  const value: string = outputs[name];
  return (
    <>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
          <span className="fx-label">{spec.outputs[name].label}</span>
          {action && value && value.length <= (spec.inputs.input.maxLength ?? Infinity) && (
            <button type="button" className="fx-link" onClick={action.run}>
              {action.label}
            </button>
          )}
        </div>
        <div
          data-output={name}
          className={mono ? 'fx-mono' : undefined}
          style={{
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            background: '#f7f7f8',
            border: '1px solid #e4e4e7',
            padding: '12px 14px',
            fontSize: mono ? 14 : 17,
            maxHeight: 420,
            overflowY: 'auto',
            userSelect: 'all',
            color: value ? undefined : '#6b6b74',
          }}
        >
          {value || 'Nothing to show'}
        </div>
      </div>
      <Figures
        items={keys
          .filter((k) => isScalar(spec.outputs[k]) && outputs[k] !== null)
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
          }))}
      />
      {keys
        .filter((k) => spec.outputs[k].kind === 'table' && outputs[k].length)
        .map((k) => (
          <Section key={k} title={spec.outputs[k].label}>
            <Table columns={spec.outputs[k].columns!} rows={outputs[k]} />
          </Section>
        ))}
    </>
  );
}

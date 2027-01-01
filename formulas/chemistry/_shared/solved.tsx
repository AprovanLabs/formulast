import { formatValue, isScalar } from 'formulast';
import { Chart, Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';

/** Leads with the output named by `solved`, for formulas that solve in several directions. */
export function Solved({
  outputs,
  spec,
  units = {},
}: ViewProps & { units?: Record<string, string> }) {
  const lead = outputs.solved as string;
  const keys = Object.keys(spec.outputs).filter((k) => k !== 'solved' && k !== lead);
  const show = (k: string) => {
    const text = formatValue(
      { ...spec.outputs[k], unit: units[k] ?? spec.outputs[k].unit },
      outputs[k],
    );
    return (
      <span data-output={k} data-long={(k === lead && text.length > 18) || undefined}>
        {text}
      </span>
    );
  };
  const chart = spec.chart;
  return (
    <>
      <Headline label={spec.outputs[lead].label} value={show(lead)} />
      <Figures
        items={keys
          .filter((k) => isScalar(spec.outputs[k]))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: show(k),
          }))}
      />
      {chart && (
        <Section title={chart.title}>
          <Chart
            chart={chart}
            columns={spec.outputs[chart.table].columns!}
            rows={outputs[chart.table]}
          />
        </Section>
      )}
      {keys
        .filter((k) => spec.outputs[k].kind === 'table')
        .map((k) => {
          const s = spec.outputs[k];
          const body = <Table columns={s.columns!} rows={outputs[k]} />;
          return chart?.table === k ? (
            <details key={k} className="fx-more">
              <summary>Show {s.label.toLowerCase()}</summary>
              {body}
            </details>
          ) : (
            <Section key={k} title={s.label}>
              {body}
            </Section>
          );
        })}
    </>
  );
}

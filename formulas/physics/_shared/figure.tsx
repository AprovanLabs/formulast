import { formatValue, isScalar } from 'formulast';
import { Chart, Figures, Headline, Section, Table, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = '#18181b';
export const BLUE = '#2563a8';
export const RUST = '#b4532a';
export const GREY = '#8a8a93';
export const PALE = '#f1f1f3';

/** Headline, then a drawing, then the remaining results. */
export function Figured({
  outputs,
  spec,
  hide = [],
  label,
  box = '0 0 400 220',
  width = 520,
  after,
  children,
}: Pick<ViewProps, 'outputs' | 'spec'> & {
  hide?: string[];
  label: string;
  box?: string;
  width?: number;
  after?: ReactNode;
  children: ReactNode;
}) {
  const all = Object.keys(spec.outputs);
  // An empty first result gives way to the next one.
  const lead = all.find((k) => outputs[k] != null) ?? all[0];
  const rest = all.filter((k) => k !== lead);
  const text = formatValue(spec.outputs[lead], outputs[lead]);
  // Empty results are hidden, as in the standard results.
  const keys = rest.filter((k) => !hide.includes(k) && outputs[k] != null);
  const chart = spec.chart;
  return (
    <>
      <Headline
        label={spec.outputs[lead].label}
        value={
          <span data-output={lead} data-long={text.length > 18 || undefined}>
            {text}
          </span>
        }
      />
      <svg
        viewBox={box}
        role="img"
        aria-label={label}
        style={{
          width: '100%',
          maxWidth: width,
          alignSelf: 'center',
          display: 'block',
          fontSize: 12,
          fill: GREY,
        }}
      >
        {children}
      </svg>
      {after}
      <Figures
        items={keys
          .filter((k) => isScalar(spec.outputs[k]))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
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
          const t = spec.outputs[k];
          const body = <Table columns={t.columns!} rows={outputs[k]} />;
          return chart?.table === k ? (
            <details key={k} className="fx-more">
              <summary>Show {t.label.toLowerCase()}</summary>
              {body}
            </details>
          ) : (
            <Section key={k} title={t.label}>
              {body}
            </Section>
          );
        })}
    </>
  );
}

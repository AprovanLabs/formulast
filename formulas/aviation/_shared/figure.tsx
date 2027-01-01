import { formatValue, leadOf } from 'formulast';
import { Figures, Headline, Results, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = 'var(--ink, #18181b)';
export const MUTED = 'var(--muted, #6b6b74)';
export const LINE = 'var(--edge, #d0d0d5)';
export const WASH = 'var(--wash, #f7f7f8)';
export const ACCENT = 'var(--hue, #2563a8)';
export const BAD = 'var(--bad, #b42318)';

/** The headline, a drawing, and then the remaining results. */
export function Figured({
  inputs,
  outputs,
  spec,
  label,
  box = '0 0 400 260',
  children,
}: Pick<ViewProps, 'inputs' | 'outputs' | 'spec'> & {
  label: string;
  box?: string;
  children: ReactNode;
}) {
  const lead = leadOf(spec, inputs, outputs);
  const keys = Object.keys(spec.outputs).filter((k) => k !== lead && outputs[k] != null);
  const many = keys.filter((k) => Array.isArray(outputs[k]));
  const tables = {
    ...spec,
    headline: undefined,
    outputs: Object.fromEntries(many.map((k) => [k, spec.outputs[k]])),
  };
  const text = lead ? formatValue(spec.outputs[lead], outputs[lead]) : '';
  return (
    <>
      {lead && (
        <Headline
          label={spec.outputs[lead].label}
          note={spec.outputs[lead].help}
          value={
            <span data-output={lead} data-long={text.length > 18 || undefined}>
              {text}
            </span>
          }
        />
      )}
      <svg
        viewBox={box}
        role="img"
        aria-label={label}
        style={{
          width: '100%',
          maxWidth: 520,
          alignSelf: 'center',
          display: 'block',
          fontSize: 13,
          fill: MUTED,
        }}
      >
        {children}
      </svg>
      <Figures
        items={keys
          .filter((k) => !many.includes(k))
          .map((k) => ({
            label: spec.outputs[k].label,
            help: spec.outputs[k].help,
            value: <span data-output={k}>{formatValue(spec.outputs[k], outputs[k])}</span>,
          }))}
      />
      {many.length > 0 && <Results spec={tables} outputs={outputs} inputs={inputs} />}
    </>
  );
}

import { formatValue, leadOf } from 'formulast';
import { Headline, Results, type ViewProps } from 'formulast/ui';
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
  const rest = { ...spec, headline: undefined, outputs: { ...spec.outputs } };
  if (lead) delete rest.outputs[lead];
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
      <Results spec={rest} outputs={outputs} inputs={inputs} />
    </>
  );
}

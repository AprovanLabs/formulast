import { Results, Section, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const ink = { stroke: 'var(--ink)', fill: 'none', strokeWidth: 1.5 };
export const guide = {
  stroke: 'var(--muted)',
  fill: 'none',
  strokeWidth: 1,
  strokeDasharray: '5 4',
};
export const label = { fill: 'var(--muted)', fontSize: 13, textAnchor: 'middle' as const };

/** Single-value results, a drawing, then any tables. */
export function Drawing({
  spec,
  outputs,
  inputs,
  title,
  height,
  children,
}: Pick<ViewProps, 'spec' | 'outputs' | 'inputs'> & {
  title: string;
  height: number;
  children: ReactNode;
}) {
  const keys = Object.keys(spec.outputs);
  const part = (many: boolean) => ({
    ...spec,
    outputs: Object.fromEntries(
      keys.filter((k) => Array.isArray(outputs[k]) === many).map((k) => [k, spec.outputs[k]]),
    ),
  });
  return (
    <>
      <Results spec={part(false)} outputs={outputs} inputs={inputs} />
      <Section title={title}>
        <svg
          viewBox={`0 0 360 ${height}`}
          role="img"
          aria-label={title}
          style={{ display: 'block', width: '100%', maxWidth: 420, margin: '0 auto' }}
        >
          {children}
        </svg>
      </Section>
      {keys.some((k) => Array.isArray(outputs[k])) && (
        <Results spec={part(true)} outputs={outputs} inputs={inputs} />
      )}
    </>
  );
}

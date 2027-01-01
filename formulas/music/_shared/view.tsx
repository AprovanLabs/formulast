import { leadOf } from 'formulast';
import { Results, Section, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const INK = 'var(--ink, #18181b)';
export const MUTED = 'var(--muted, #6b6b74)';
export const EDGE = 'var(--edge, #d0d0d5)';
export const WASH = 'var(--wash, #f7f7f8)';
export const PAPER = '#fff';

/** The standard results with a picture under the headline. */
export function Layout({
  view,
  title,
  hide = [],
  children,
}: {
  view: ViewProps;
  title: string;
  hide?: string[];
  children: ReactNode;
}) {
  const { spec, outputs, inputs } = view;
  const head = leadOf(spec, inputs, outputs)!;
  const rest: Record<string, any> = {};
  for (const k of Object.keys(spec.outputs))
    if (k !== head && !hide.includes(k)) rest[k] = outputs[k];
  const top = { ...spec, headline: undefined, chart: undefined };
  // A leading list keeps the lower half from promoting another headline.
  const below = {
    ...spec,
    headline: undefined,
    outputs: {
      none: { kind: 'list' as const, label: '', of: { kind: 'text' as const, label: '' } },
      ...spec.outputs,
    },
  };
  return (
    <>
      <Results spec={top} outputs={{ [head]: outputs[head] }} inputs={inputs} />
      <Section title={title}>{children}</Section>
      <Results spec={below} outputs={rest} inputs={inputs} />
    </>
  );
}

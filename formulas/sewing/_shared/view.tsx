import { Results, type ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';

export const W = 320;
export const H = 260;

/** The headline, a drawing, and then the remaining standard results. */
export function WithFigure({
  spec,
  inputs,
  outputs,
  label,
  caption,
  children,
}: Pick<ViewProps, 'spec' | 'inputs' | 'outputs'> & {
  label: string;
  caption: string;
  children: ReactNode;
}) {
  const [head, ...rest] = Object.keys(spec.outputs);
  const others: typeof spec.outputs = {
    // An empty list in front keeps the kit from choosing a second headline.
    gap: { kind: 'list', label: 'Gap', of: { kind: 'text', label: 'Gap' } },
  };
  for (const k of rest) others[k] = spec.outputs[k];
  return (
    <>
      <Results
        spec={{ ...spec, outputs: { [head]: spec.outputs[head] } }}
        outputs={outputs}
        inputs={inputs}
      />
      <figure className="fx-chart" style={{ maxWidth: 400, width: '100%', margin: '0 auto' }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          {children}
        </svg>
        <figcaption style={{ justifyContent: 'center', textAlign: 'center' }}>{caption}</figcaption>
      </figure>
      <Results
        spec={{ ...spec, outputs: others }}
        outputs={{ ...outputs, gap: [] }}
        inputs={inputs}
      />
    </>
  );
}

import { isBlock } from 'formulast';
import { Results, Section, type ViewProps } from 'formulast/ui';
import type { CSSProperties, ReactNode } from 'react';

export const BOX: CSSProperties = {
  margin: 0,
  padding: '12px 14px',
  maxHeight: 320,
  overflow: 'auto',
  border: '1px solid var(--line)',
  borderRadius: 8,
  background: 'var(--card)',
  color: 'var(--ink)',
  font: '13.5px / 1.6 var(--mono)',
  whiteSpace: 'pre-wrap',
  overflowWrap: 'anywhere',
};

/** The standard results with a highlighted passage between the figures and the blocks. */
export function WithHighlight({
  props: { spec, outputs, inputs, standard },
  title,
  children,
}: {
  props: ViewProps;
  title: string;
  children?: ReactNode;
}) {
  if (!children) return <>{standard}</>;
  const part = (blocks: boolean) => ({
    ...spec,
    outputs: Object.fromEntries(
      Object.entries(spec.outputs).filter(([, s]) => isBlock(s) === blocks),
    ),
  });
  const blocks = part(true);
  const any = Object.keys(blocks.outputs).some(
    (k) => !blocks.outputs[k].hidden && outputs[k] && outputs[k].length,
  );
  return (
    <>
      <Results spec={part(false)} outputs={outputs} inputs={inputs} />
      <Section title={title}>{children}</Section>
      {any && (
        <Results spec={{ ...blocks, headline: undefined }} outputs={outputs} inputs={inputs} />
      )}
    </>
  );
}

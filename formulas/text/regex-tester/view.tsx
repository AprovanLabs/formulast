import type { ViewProps } from 'formulast/ui';
import type { ReactNode } from 'react';
import { BOX, WithHighlight } from '../_shared/w1-text-view';

export default function View(props: ViewProps) {
  const text: string = props.inputs.text;
  const list: { start: number; end: number }[] = props.outputs.matches;
  if (!list.length) return <>{props.standard}</>;
  const out: ReactNode[] = [];
  let at = 0;
  list.forEach(({ start, end }, i) => {
    if (start > at) out.push(text.slice(at, start));
    out.push(
      end > start ? (
        <mark
          key={i}
          title={`Match ${i + 1}`}
          style={{
            background: i % 2 ? 'var(--brand-wash)' : 'var(--sun-wash)',
            color: 'var(--ink)',
            borderBottom: `2px solid ${i % 2 ? 'var(--brand)' : 'var(--sun)'}`,
          }}
        >
          {text.slice(start, end)}
        </mark>
      ) : (
        <span
          key={i}
          title={`Empty match ${i + 1}`}
          style={{ borderLeft: '2px solid var(--brand)', marginRight: 1 }}
        />
      ),
    );
    at = end;
  });
  out.push(text.slice(at));
  return (
    <WithHighlight props={props} title="Matches in context">
      <div style={BOX}>{out}</div>
    </WithHighlight>
  );
}

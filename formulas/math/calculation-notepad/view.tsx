import { Figures, Headline, Note, Results, Section, type ViewProps } from 'formulast/ui';

interface Line {
  line: number;
  kind: string;
  label: string | null;
  expression: string;
  result: string | null;
  error: string | null;
}

const num = { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const;

export default function View({ inputs, outputs, spec }: ViewProps) {
  const lines = outputs.lines as Line[];
  const running = outputs.runningText as (string | null)[];
  const rest = {
    ...outputs,
    result: null,
    last: null,
    counted: null,
    problems: null,
    value: null,
    lines: [],
    sections: outputs.sections.length > 1 ? outputs.sections : [],
  };
  const slim = (k: string, drop: string[]) => ({
    ...spec.outputs[k],
    columns: Object.fromEntries(
      Object.entries(spec.outputs[k].columns!).filter(([c]) => !drop.includes(c)),
    ),
  });
  const shown = {
    ...spec,
    outputs: {
      sections: slim('sections', ['value']),
      variables: slim('variables', ['value']),
      sheet: spec.outputs.sheet,
    },
  };
  return (
    <>
      <Headline label={outputs.lead} value={<span data-output="result">{outputs.result}</span>} />
      {outputs.problems && <Note>{outputs.problems}</Note>}
      <Section title="Lines">
        <ol
          style={{ listStyle: 'none', margin: 0, padding: 0, borderTop: '1px solid var(--line)' }}
        >
          {lines.map((l, i) => {
            if (l.kind === 'heading')
              return (
                <li
                  key={l.line}
                  style={{
                    padding: '14px 0 6px',
                    fontWeight: 650,
                    borderBottom: '1px solid var(--edge)',
                    overflowWrap: 'anywhere',
                  }}
                >
                  {l.label}
                </li>
              );
            const sub = l.kind === 'subtotal';
            const quiet = l.kind === 'variable' || l.kind === 'aside';
            return (
              <li
                key={l.line}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '2em minmax(0, 1fr) auto',
                  gap: '2px 10px',
                  alignItems: 'baseline',
                  padding: '7px 0',
                  borderTop: sub ? '1px solid var(--ink)' : undefined,
                  borderBottom: '1px solid var(--line)',
                  fontWeight: sub ? 650 : undefined,
                }}
              >
                <span style={{ ...num, color: 'var(--muted)', fontSize: 12 }}>{l.line}</span>
                <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>
                  {l.label && l.kind !== 'variable' && (
                    <span style={{ display: 'block' }}>{l.label}</span>
                  )}
                  <span
                    style={{
                      fontFamily: 'var(--mono)',
                      fontSize: 13,
                      color: l.label && l.kind !== 'variable' ? 'var(--muted)' : 'var(--soft)',
                    }}
                  >
                    {l.expression}
                  </span>
                  {l.error && (
                    <span style={{ display: 'block', color: 'var(--bad)', fontSize: 13 }}>
                      {l.error}
                    </span>
                  )}
                </span>
                <span style={{ ...num, textAlign: 'right' }}>
                  <span style={{ display: 'block', color: quiet ? 'var(--soft)' : 'var(--ink)' }}>
                    {l.result}
                  </span>
                  {(running[i] && !sub) || quiet ? (
                    <span style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                      {running[i]
                        ? `Σ ${running[i]}`
                        : l.kind === 'variable'
                          ? 'variable'
                          : 'not counted'}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </Section>
      <Figures
        items={[
          ...(outputs.last && outputs.last !== outputs.result
            ? [{ label: 'Last result', value: outputs.last }]
            : []),
          { label: 'Lines counted', value: String(outputs.counted) },
        ]}
      />
      <Results spec={shown} outputs={rest} inputs={inputs} />
    </>
  );
}

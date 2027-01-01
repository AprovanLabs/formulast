import { formatValue } from 'formulast';
import { Figures, Results, Section, type ViewProps } from 'formulast/ui';

export interface Swatch {
  hex: string;
  label: string;
  detail?: string;
}

/** Colors side by side in one strip, with a caption for each beneath. */
export function Swatches({ title, swatches }: { title?: string; swatches: Swatch[] }) {
  return (
    <Section title={title}>
      <div
        aria-hidden="true"
        style={{ display: 'flex', height: 96, border: '1px solid var(--line)' }}
      >
        {swatches.map((s, i) => (
          <div key={i} style={{ flex: '1 1 0', minWidth: 0, background: s.hex }} />
        ))}
      </div>
      <ul
        style={{
          listStyle: 'none',
          margin: '10px 0 0',
          padding: 0,
          display: 'grid',
          gridTemplateColumns: `repeat(${swatches.length === 3 ? 3 : 2}, minmax(0, 1fr))`,
          gap: '10px 12px',
        }}
      >
        {swatches.map((s, i) => (
          <li key={i} style={{ minWidth: 0, fontSize: 13, lineHeight: 1.4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)' }}>
              <span
                aria-hidden="true"
                style={{
                  flex: 'none',
                  width: 10,
                  height: 10,
                  background: s.hex,
                  border: '1px solid var(--line)',
                }}
              />
              <span style={{ overflowWrap: 'anywhere' }}>{s.label}</span>
            </div>
            <div
              style={{
                color: 'var(--ink)',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                overflowWrap: 'anywhere',
              }}
            >
              {s.hex}
            </div>
            {s.detail && (
              <div style={{ color: 'var(--muted)', overflowWrap: 'anywhere' }}>{s.detail}</div>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

type Props = Pick<ViewProps, 'spec' | 'outputs'>;

const pick = (spec: Props['spec'], keep: (k: string) => boolean) => ({
  ...spec,
  headline: undefined,
  outputs: Object.fromEntries(Object.entries(spec.outputs).filter(([k]) => keep(k))),
});

/** The leading output, drawn as the standard results draw it. */
export function Lead({ spec, outputs, name }: Props & { name: string }) {
  return <Results spec={pick(spec, (k) => k === name)} outputs={outputs} />;
}

/** The remaining single values that are present. */
export function Rest({ spec, outputs, skip }: Props & { skip: string[] }) {
  const shown = pick(spec, (k) => !skip.includes(k) && !Array.isArray(outputs[k]));
  return (
    <Figures
      items={Object.keys(shown.outputs)
        .filter((k) => outputs[k] !== null)
        .map((k) => ({
          label: shown.outputs[k].label,
          help: shown.outputs[k].help,
          value: <span data-output={k}>{formatValue(shown.outputs[k], outputs[k])}</span>,
        }))}
    />
  );
}

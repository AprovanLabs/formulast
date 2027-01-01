import { formatValue } from 'formulast';
import { Figures, Headline, Section, type ViewProps } from 'formulast/ui';
import { BitRow } from '../_shared/bits';

export default function View({ outputs: o, spec }: ViewProps) {
  return (
    <>
      <Headline
        label="Result (unsigned)"
        value={<span data-output="unsigned">{o.unsigned}</span>}
      />
      <Figures
        items={['signed', 'hexadecimal', 'binary', 'ones'].map((k) => ({
          label: spec.outputs[k].label,
          value: (
            <span data-output={k} className="fx-mono">
              {formatValue(spec.outputs[k], o[k])}
            </span>
          ),
        }))}
      />
      <Section title="Bit patterns">
        <div style={{ display: 'grid', gap: 10 }}>
          {o.rows.map((r: { name: string; bits: string }) => (
            <div key={r.name}>
              <div style={{ fontSize: 12, color: '#6b6b74', marginBottom: 2 }}>{r.name}</div>
              <BitRow groups={[{ bits: r.bits }]} />
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}

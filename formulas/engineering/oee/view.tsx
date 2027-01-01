import { formatValue } from 'formulast';
import { Figures, Headline, Note, Section, Shares, type ViewProps } from 'formulast/ui';

export default function View({ inputs: i, outputs: o, spec }: ViewProps) {
  const show = (k: string) => <span data-output={k}>{formatValue(spec.outputs[k], o[k])}</span>;
  const net = (i.cycle * i.total) / 60;
  return (
    <>
      <Headline label="OEE" value={show('oee')} />
      <div style={{ display: 'grid', gap: 10 }}>
        {['availability', 'performance', 'quality'].map((k) => (
          <div key={k}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{spec.outputs[k].label}</span>
              <strong>{show(k)}</strong>
            </div>
            <div style={{ height: 8, background: '#ececee', marginTop: 4 }}>
              <div style={{ height: 8, width: `${Math.min(100, o[k])}%`, background: '#18181b' }} />
            </div>
          </div>
        ))}
      </div>
      {o.performance > 100 && (
        <Note>Performance is over 100%, so the ideal cycle time is probably too slow.</Note>
      )}
      <Section title="Where planned time went">
        <Shares
          format={(v) => `${Math.round(v * 10) / 10} min`}
          parts={[
            { label: 'Productive', value: o.productive },
            { label: 'Stops', value: i.downtime },
            { label: 'Slow running', value: o.runTime - net },
            { label: 'Rejects', value: net - o.productive },
          ]}
        />
      </Section>
      <Figures
        items={['runTime', 'good'].map((k) => ({ label: spec.outputs[k].label, value: show(k) }))}
      />
    </>
  );
}

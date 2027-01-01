import { formatValue } from 'formulast';
import { Results, Section, Shares, type ViewProps } from 'formulast/ui';

export default function View({ outputs: o, spec }: ViewProps) {
  const { bySpeed, ...figures } = spec.outputs;
  return (
    <>
      <Results spec={{ ...spec, outputs: figures }} outputs={o} />
      {o.total > 0 && (
        <Section title="Where the distance goes">
          <Shares
            format={(v) => formatValue(spec.outputs.total, v)}
            parts={[
              { label: 'Reacting', value: o.reactionDistance },
              { label: 'Braking', value: o.brakingDistance },
            ]}
          />
        </Section>
      )}
      <Results spec={{ ...spec, outputs: { bySpeed } }} outputs={o} />
    </>
  );
}

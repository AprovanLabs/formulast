import { Section, type ViewProps } from 'formulast/ui';
import { Grid, Layout } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  return (
    <Layout
      spec={spec}
      outputs={o}
      note={
        o.status === 'none'
          ? 'The equations contradict each other.'
          : spec.outputs.status.options![o.status]
      }
      hide={['status', 'values', 'reduced']}
      after={
        <Section title={spec.outputs.reduced.label}>
          <Grid text={o.reduced} name="reduced" small />
        </Section>
      }
    />
  );
}

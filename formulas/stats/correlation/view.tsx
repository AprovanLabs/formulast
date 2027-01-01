import type { ViewProps } from 'formulast/ui';
import { Layout, Scatter } from '../_shared/view';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  return (
    <Layout spec={spec} outputs={o} note={o.strength} hide={['strength']}>
      <Scatter points={inputs.points} label={`Scatter plot of ${o.n} points`} />
    </Layout>
  );
}

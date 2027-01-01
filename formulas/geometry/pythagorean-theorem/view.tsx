import type { ViewProps } from 'formulast/ui';
import { Layout, Triangle } from '../_shared/view';

export default function View({ spec, outputs: o, inputs }: ViewProps) {
  const which = inputs.a === null ? 'Leg a' : inputs.b === null ? 'Leg b' : 'Hypotenuse c';
  // Rest the triangle on leg a with the right angle at the lower right.
  return (
    <Layout spec={spec} outputs={o} note={which}>
      <Triangle
        sides={[o.legB, o.hypotenuse, o.legA]}
        angles={[o.angleB, 90, o.angleA]}
        names={['b', 'c', 'a']}
      />
    </Layout>
  );
}

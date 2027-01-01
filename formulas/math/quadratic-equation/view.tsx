import type { ViewProps } from 'formulast/ui';
import { Curve, Layout } from '../_shared/view';

export default function View({ spec, outputs: o, inputs: { a, b, c } }: ViewProps) {
  const half =
    Math.sqrt(Math.abs(o.discriminant)) / (2 * Math.abs(a)) || Math.max(1, Math.abs(o.vertexX) / 2);
  const w = 1.8 * half;
  return (
    <Layout spec={spec} outputs={o} note={o.nature} hide={['nature']}>
      <Curve
        fn={(x) => (a * x + b) * x + c}
        x0={o.vertexX - w}
        x1={o.vertexX + w}
        roots={o.root1 === null ? [] : [o.root1, o.root2]}
      />
    </Layout>
  );
}

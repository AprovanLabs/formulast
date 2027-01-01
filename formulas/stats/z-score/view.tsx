import type { ViewProps } from 'formulast/ui';
import { Bell, Layout } from '../_shared/view';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  return (
    <Layout
      spec={spec}
      outputs={o}
      note={`Above ${o.percentile.toFixed(1)}% of a normal distribution`}
    >
      <Bell
        mean={i.mean}
        sd={i.sd}
        from={-Infinity}
        to={o.z}
        label={`Normal curve shaded up to z = ${o.z.toFixed(2)}`}
      />
    </Layout>
  );
}

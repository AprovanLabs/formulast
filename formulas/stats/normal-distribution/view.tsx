import type { ViewProps } from 'formulast/ui';
import { Bell, Layout } from '../_shared/view';

export default function View({ spec, outputs: o, inputs: i }: ViewProps) {
  const z = (x: number) => (x - i.mean) / i.sd;
  const range = i.upper !== null;
  return (
    <Layout spec={spec} outputs={o} note={o.region} hide={['region']}>
      <Bell
        mean={i.mean}
        sd={i.sd}
        from={range ? z(i.x) : -Infinity}
        to={range ? z(i.upper) : z(i.x)}
        label={`Normal curve with the region ${o.region.toLowerCase()} shaded`}
      />
    </Layout>
  );
}

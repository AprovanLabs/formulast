import type { ViewProps } from 'formulast/ui';
import { Curve, Layout } from '../_shared/view';

export default function View({ spec, outputs: o, inputs: { a, b, c, d } }: ViewProps) {
  const m: number = o.inflectionX;
  const crit = Math.sqrt(Math.abs(b * b - 3 * a * c)) / (3 * Math.abs(a));
  const far = Math.max(crit, ...o.realRoots.map((r: number) => Math.abs(r - m)));
  const w = 1.5 * (far || Math.max(1, Math.abs(m) / 2));
  return (
    <Layout spec={spec} outputs={o} note={o.nature} hide={['nature', 'realRoots']}>
      <Curve fn={(x) => ((a * x + b) * x + c) * x + d} x0={m - w} x1={m + w} roots={o.realRoots} />
    </Layout>
  );
}

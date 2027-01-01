import type { ViewProps } from 'formulast/ui';
import { fromEdge } from '../_shared/common';
import { Precise } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  const keys = ['rateA', 'rateB', 'difference', 'lower', 'upper'];
  const sizes = [fromEdge(o.rateA), fromEdge(o.rateB), (o.upper - o.lower) / 2];
  return <Precise spec={spec} outputs={o} groups={[{ keys, sizes }]} />;
}

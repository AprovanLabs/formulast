import type { ViewProps } from 'formulast/ui';
import { Precise } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  return (
    <Precise
      spec={spec}
      outputs={o}
      groups={[{ keys: ['margin', 'lower', 'upper'], sizes: [o.margin] }]}
    />
  );
}

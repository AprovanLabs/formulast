import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  return (
    <Shown
      spec={spec}
      outputs={outputs}
      hide={['cnRatio', 'addAmount', ...(outputs.addAmount === 0 ? ['balancedMoisture'] : [])]}
      labels={outputs.addAmount === 0 ? { waterToAdd: 'Water to add' } : {}}
    />
  );
}

import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  return (
    <Shown
      spec={spec}
      outputs={outputs}
      hide={
        inputs.street === 'turn'
          ? ['nextCard', 'byRiver']
          : [inputs.seeBoth ? 'byRiver' : 'nextCard']
      }
    />
  );
}

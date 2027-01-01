import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  return (
    <Shown
      spec={spec}
      outputs={outputs}
      hide={outputs.avg === null ? ['era'] : []}
      labels={{
        line:
          outputs.avg === null
            ? 'Earned run average'
            : outputs.era === null
              ? 'AVG / OBP / SLG'
              : 'Stat line',
      }}
    />
  );
}

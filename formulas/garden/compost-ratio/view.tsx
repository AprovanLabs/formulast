import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  const { cnRatio: _c, addAmount: _a, ...shown } = spec.outputs;
  const balanced = outputs.addAmount === 0;
  if (balanced) delete shown.balancedMoisture;
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={balanced ? { waterToAdd: { label: 'Water to add' } } : {}}
    />
  );
}

import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  const metric = inputs.units === 'metric';
  delete shown[metric ? 'liters' : 'gallons'];
  delete shown[metric ? 'weightLb' : 'weightKg'];
  if (!inputs.displacement) delete shown.gross;
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={{ weightLb: { label: 'Weight of water' } }}
    />
  );
}

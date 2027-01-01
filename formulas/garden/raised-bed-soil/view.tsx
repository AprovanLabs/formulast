import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  delete shown[inputs.units === 'metric' ? 'liters' : 'cubicFeet'];
  return <Shown spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}

import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const byRate = inputs.rate !== null && inputs.rate !== undefined;
  const shown = { ...spec.outputs };
  delete shown.nitrogenRate;
  if (byRate) delete shown[inputs.units === 'metric' ? 'productKg' : 'productLb'];
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={{ answer: { label: byRate ? 'Fertilizer to spread' : 'Nitrogen rate' } }}
    />
  );
}

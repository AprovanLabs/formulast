import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  delete shown[inputs.unit === 'yd' ? 'yards' : 'meters'];
  const p = { unit: inputs.unit, help: undefined };
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={{ needed: p, leftover: p }}
    />
  );
}

import type { ViewProps } from 'formulast/ui';
import { Lead } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const { recipe: _r, ...rest } = spec.outputs;
  return (
    <Lead
      spec={{ ...spec, outputs: rest }}
      outputs={outputs}
      head={inputs.known === 'coffee' ? 'water' : 'coffee'}
    />
  );
}

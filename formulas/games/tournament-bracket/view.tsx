import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  const draw = shown.draw;
  delete shown.draw;
  return (
    <Shown
      spec={{ ...spec, outputs: { ...shown, draw } }}
      outputs={outputs}
      patch={inputs.format === 'double' ? { rounds: { label: 'Rounds on the longest path' } } : {}}
    />
  );
}

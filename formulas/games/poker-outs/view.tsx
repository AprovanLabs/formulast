import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  const both = inputs.street === 'flop' && inputs.seeBoth;
  delete shown[both ? 'byRiver' : 'nextCard'];
  if (inputs.street === 'turn') delete shown.byRiver;
  return (
    <Shown
      spec={{ ...spec, outputs: shown }}
      outputs={outputs}
      patch={{ chance: { label: both ? 'Chance by the river' : 'Chance on the next card' } }}
    />
  );
}

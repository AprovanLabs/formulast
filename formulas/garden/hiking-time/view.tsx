import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  const { totalMinutes: _t, ...shown } = spec.outputs;
  return <Shown spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}

import type { ViewProps } from 'formulast/ui';
import { Lead } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  const { minMinutes: _a, maxMinutes: _b, ...shown } = spec.outputs;
  return <Lead spec={{ ...spec, outputs: shown }} outputs={outputs} />;
}

import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const shown = { ...spec.outputs };
  if (!inputs.previous) delete shown.added;
  const unit = inputs.scale === 'c' ? '°C-days' : '°F-days';
  return <Shown spec={{ ...spec, outputs: shown }} outputs={outputs} patch={{ total: { unit } }} />;
}

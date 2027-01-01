import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const p = { unit: inputs.unit, help: undefined };
  return <Shown spec={spec} outputs={outputs} patch={{ actualWidth: p, unadjustedWidth: p }} />;
}

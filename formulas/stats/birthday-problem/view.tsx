import type { ViewProps } from 'formulast/ui';
import { Precise } from '../_shared/view';

export default function View({ spec, outputs }: ViewProps) {
  return <Precise spec={spec} outputs={outputs} />;
}

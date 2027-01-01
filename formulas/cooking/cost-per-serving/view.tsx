import type { ViewProps } from 'formulast/ui';
import { Lead } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  return <Lead spec={spec} outputs={outputs} />;
}

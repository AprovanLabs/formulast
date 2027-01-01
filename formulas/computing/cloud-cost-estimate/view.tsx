import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="Where the money goes"
      parts={[
        ['compute', 'Compute'],
        ['storageCost', 'Storage'],
        ['egressCost', 'Outbound traffic'],
        ['fixedCost', 'Fixed fees'],
      ]}
    />
  );
}

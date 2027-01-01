import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="Where the raw space goes"
      parts={[
        ['usable', 'Usable'],
        ['protection', 'Protection'],
        ['spare', 'Hot spare'],
      ]}
      table="comparison"
    />
  );
}

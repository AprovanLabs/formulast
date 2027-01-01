import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="How the samples divide"
      parts={[
        ['trainCount', 'Training'],
        ['validationCount', 'Validation'],
        ['testCount', 'Test'],
      ]}
    />
  );
}

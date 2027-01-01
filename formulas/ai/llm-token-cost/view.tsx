import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="Monthly cost by token type"
      parts={[
        ['inputCost', 'Input'],
        ['cachedCost', 'Cached input'],
        ['outputCost', 'Output'],
      ]}
    />
  );
}

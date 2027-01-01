import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="Memory breakdown"
      parts={[
        ['weights', 'Weights'],
        ['cache', 'KV cache'],
        ['extra', 'Overhead'],
      ]}
    />
  );
}

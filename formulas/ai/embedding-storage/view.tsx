import type { ViewProps } from 'formulast/ui';
import { SplitView } from '../_shared/shares';

export default function View(props: ViewProps) {
  return (
    <SplitView
      props={props}
      title="Storage breakdown"
      parts={[
        ['raw', 'Vectors'],
        ['graph', 'Index links'],
        ['meta', 'Metadata and overhead'],
      ]}
      table="comparison"
    />
  );
}

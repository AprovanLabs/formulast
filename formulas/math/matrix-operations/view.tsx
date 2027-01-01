import type { ViewProps } from 'formulast/ui';
import { Grid, Layout } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  return (
    <Layout
      spec={spec}
      outputs={o}
      hide={['size', 'entries']}
      head={
        <div>
          <div className="fx-label" style={{ marginBottom: 10 }}>
            Result ({o.size})
          </div>
          <Grid text={o.result} name="result" />
        </div>
      }
    />
  );
}

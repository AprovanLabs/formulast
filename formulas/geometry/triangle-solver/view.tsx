import { Note, type ViewProps } from 'formulast/ui';
import { Layout, Triangle } from '../_shared/view';

export default function View({ spec, outputs: o }: ViewProps) {
  return (
    <Layout
      spec={spec}
      outputs={o}
      note={`${o.kind} · ${o.method}`}
      hide={['kind', 'method', 'alternative']}
    >
      <Triangle sides={[o.sideA, o.sideB, o.sideC]} angles={[o.degA, o.degB, o.degC]} />
      {o.alternative && <Note>These values also fit a second triangle: {o.alternative}.</Note>}
    </Layout>
  );
}

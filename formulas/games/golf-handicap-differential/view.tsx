import type { ViewProps } from 'formulast/ui';
import { Shown } from '../_shared/view';

export default function View({ outputs, spec }: ViewProps) {
  const headline =
    outputs.index === null
      ? {
          ...spec.outputs.headline,
          label: 'Score differential',
          help: 'Three rounds are needed for a handicap index.',
        }
      : { ...spec.outputs.headline, label: 'Handicap index' };
  return (
    <Shown
      spec={{ ...spec, outputs: { ...spec.outputs, headline } }}
      outputs={outputs}
      hide={['index']}
    />
  );
}

import type { ViewProps } from 'formulast/ui';
import { Solved } from '../_shared/solved';

export default function View(props: ViewProps) {
  const { inputs, spec } = props;
  return (
    <Solved
      {...props}
      units={{
        lambda: spec.inputs.lengthUnit.options![inputs.lengthUnit],
        freq: spec.inputs.frequencyUnit.options![inputs.frequencyUnit],
      }}
    />
  );
}

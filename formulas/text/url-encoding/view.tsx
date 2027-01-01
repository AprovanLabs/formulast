import type { ViewProps } from 'formulast/ui';
import { TextResult } from '../_shared/result';

export default function View(props: ViewProps) {
  return (
    <TextResult
      props={props}
      name="result"
      mono={true}
      action={{
        label: props.inputs.direction === 'encode' ? 'Decode this' : 'Encode this',
        run: () => {
          props.set('input', props.outputs.result);
          props.set('direction', props.inputs.direction === 'encode' ? 'decode' : 'encode');
        },
      }}
    />
  );
}

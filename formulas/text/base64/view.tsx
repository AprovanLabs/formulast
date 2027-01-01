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
          const enc = props.inputs.direction === 'encode';
          props.set('input', props.outputs.result);
          props.set('direction', enc ? 'decode' : 'encode');
          if (!enc && props.outputs.shownAs !== 'UTF-8 text') props.set('form', 'hex');
        },
      }}
    />
  );
}

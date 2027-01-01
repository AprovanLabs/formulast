import type { ViewProps } from 'formulast/ui';
import { Solved } from '../_shared/solved';

export default function View(props: ViewProps) {
  return <Solved {...props} units={{ p: props.spec.inputs.unit.options![props.inputs.unit] }} />;
}

import type { ViewProps } from 'formulast/ui';
import { TextResult } from '../_shared/result';

export default function View(props: ViewProps) {
  return <TextResult props={props} name="words" mono={false} hide={['capitalized']} />;
}

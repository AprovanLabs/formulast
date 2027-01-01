import type { ViewProps } from 'formulast/ui';
import { WithExport } from '../_shared/w3-charts-view';

/** A year of months is tall, so the figures come first. */
export default function View({ spec, outputs, inputs }: ViewProps) {
  return (
    <WithExport spec={spec} outputs={outputs} inputs={inputs} figuresFirst fold={['streaks']} />
  );
}

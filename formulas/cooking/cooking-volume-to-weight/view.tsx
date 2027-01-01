import type { ViewProps } from 'formulast/ui';
import { Lead } from '../_shared/view';

export default function View({ inputs, outputs, spec }: ViewProps) {
  const fromWeight = ['g', 'kg', 'oz', 'lb'].includes(inputs.unit);
  const head = !fromWeight ? 'grams' : outputs.cups >= 0.25 ? 'cups' : 'tablespoons';
  return <Lead spec={spec} outputs={outputs} head={head} />;
}

import type { ViewProps } from 'formulast/ui';
import { Plan } from '../_shared/plan';

export default function View(props: ViewProps) {
  return <Plan {...props} lead="perContainer" />;
}

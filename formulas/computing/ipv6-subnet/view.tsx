import type { ViewProps } from 'formulast/ui';
import { BlocksView } from '../_shared/blocks';

export default function View(props: ViewProps) {
  return <BlocksView props={props} list="subnets" />;
}

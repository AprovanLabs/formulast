import type { ViewProps } from 'formulast/ui';
import { ByUnits } from '../_shared/units';

export default function View(props: ViewProps) {
  return (
    <ByUnits {...props} pairs={{ liters: 'gallons', lostL: 'lostGal', overflowL: 'overflowGal' }} />
  );
}

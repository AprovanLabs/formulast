import type { ViewProps } from 'formulast/ui';
import { ByUnits } from '../_shared/units';

export default function View(props: ViewProps) {
  return (
    <ByUnits {...props} pairs={{ densityAltM: 'densityAltFt', pressureAltM: 'pressureAltFt' }} />
  );
}

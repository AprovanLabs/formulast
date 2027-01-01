import { distanceUnit, fuelUnit } from '../_shared/common';
import { withUnits } from '../_shared/view';

export default withUnits(
  ({ units }) => ({
    fuel: fuelUnit(units),
    totalDistance: distanceUnit(units),
    costPerDistance: { label: `Cost per ${units === 'us' ? 'mile' : 'km'}` },
  }),
  ['fuelUnits'],
);

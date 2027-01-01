import { distanceUnit, fuelUnit } from '../_shared/common';
import { withUnits } from '../_shared/view';

export default withUnits(
  ({ units }) => {
    const e = units === 'us' ? 'mpg' : 'L/100 km';
    return {
      economy: e,
      distance: distanceUnit(units),
      fuelUsed: fuelUnit(units),
      costPerDistance: { label: `Fuel cost per ${units === 'us' ? 'mile' : 'km'}` },
      'tanks.distance': distanceUnit(units),
      'tanks.economy': e,
    };
  },
  // The headline already shows this one.
  ({ units }) => [units === 'us' ? 'mpg' : 'l100km'],
);

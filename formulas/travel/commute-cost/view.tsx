import { distanceUnit } from '../_shared/common';
import { withUnits } from '../_shared/view';

export default withUnits(({ units }) => ({ distanceYearly: distanceUnit(units) }));

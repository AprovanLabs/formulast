import { withUnits } from '../_shared/view';

export default withUnits(
  ({ distanceUnit }) => ({
    rangeAdded: { label: 'Range added', unit: distanceUnit },
    costPer100: { label: `Cost per 100 ${distanceUnit === 'mi' ? 'miles' : 'km'}` },
  }),
  ['rangeUnit'],
);

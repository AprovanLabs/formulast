import { formatNumber } from 'formulast';
import { Section, Shares } from 'formulast/ui';
import { withUnits } from '../_shared/view';

export default withUnits(
  ({ units }) => {
    const d = units === 'us' ? 'ft' : 'm';
    return {
      total: d,
      reactionDistance: d,
      brakingDistance: d,
      'bySpeed.speed': units === 'us' ? 'mph' : 'km/h',
      'bySpeed.reaction': d,
      'bySpeed.braking': d,
    };
  },
  ['distanceUnit'],
  ({ outputs: o }) =>
    o.total > 0 && (
      <Section title="Where the distance goes">
        <Shares
          format={(v) => `${formatNumber(v, { decimals: 1 })} ${o.distanceUnit}`}
          parts={[
            { label: 'Reacting', value: o.reactionDistance },
            { label: 'Braking', value: o.brakingDistance },
          ]}
        />
      </Section>
    ),
);

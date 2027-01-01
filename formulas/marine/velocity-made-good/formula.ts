import { check, defineFormula, f, radians } from 'formulast';
import { clean, duration } from '../_shared/sea';

export default defineFormula({
  title: 'Velocity made good',
  summary: 'Finds how fast a sailboat gains toward the wind, downwind, or toward a mark.',
  about:
    'Velocity made good is the part of your speed that points where you want to go. Beating and running, compare two headings: the one with the higher VMG gains more ground even if the boat feels slower. Toward a mark, the same figure is often called velocity made good on course. Use the true wind angle, since the apparent angle is smaller upwind and flatters the result. Leeway and current are left out unless your speed and angle already include them.',
  tags: [
    'vmg',
    'vmc',
    'sailing',
    'tacking angle',
    'upwind',
    'downwind',
    'true wind angle',
    'is it faster to foot off',
  ],
  equation:
    'VMG = boat speed × cos(angle)\ndownwind VMG = −boat speed × cos(true wind angle)\ndistance sailed = distance to gain ÷ |cos(angle)|',
  inputs: {
    toward: f.choice({
      label: 'Progress',
      default: 'upwind',
      options: { upwind: 'Upwind', downwind: 'Downwind', mark: 'Toward a mark' },
    }),
    speed: f.number({ label: 'Boat speed', unit: 'kt', min: 0.1, max: 70 }),
    angle: f.number({
      label: 'True wind angle',
      unit: '°',
      min: 0,
      max: 180,
      help: '0° is head to wind, 180° dead downwind.',
      follows: {
        toward: {
          mark: {
            label: 'Angle off the mark',
            help: 'Between your course and the bearing of the mark.',
          },
        },
      },
    }),
    distance: f.optional(f.number({ label: 'Distance to gain', unit: 'nmi', min: 0.1, max: 5000 })),
    otherSpeed: f.optional(
      f.number({ label: 'Speed on another heading', unit: 'kt', min: 0.1, max: 70 }),
    ),
    otherAngle: f.optional(
      f.number({ label: 'Angle on another heading', unit: '°', min: 0, max: 180 }),
    ),
  },
  outputs: {
    vmg: f.number({ label: 'Velocity made good', unit: 'kt', decimals: 2 }),
    share: f.percent({ label: 'Share of boat speed', decimals: 0 }),
    across: f.number({ label: 'Sideways speed', unit: 'kt', decimals: 2 }),
    tack: f.optional(f.number({ label: 'Tacking or gybing angle', unit: '°', decimals: 0 })),
    sailed: f.optional(f.number({ label: 'Distance sailed', unit: 'nmi', decimals: 1 })),
    time: f.optional(f.text({ label: 'Time' })),
    otherVmg: f.optional(f.number({ label: 'VMG on the other heading', unit: 'kt', decimals: 2 })),
    better: f.optional(f.text({ label: 'Faster choice' })),
  },
  compute: ({ toward, speed, angle, distance, otherSpeed, otherAngle }) => {
    check(
      (otherSpeed === null) === (otherAngle === null),
      'Enter both the speed and the angle for the other heading.',
      otherSpeed === null ? 'otherSpeed' : 'otherAngle',
    );
    const sign = toward === 'downwind' ? -1 : 1;
    const gain = (a: number) => clean(sign * Math.cos(radians(a)));
    const g = gain(angle);
    const vmg = speed * g;
    const other = otherSpeed === null ? null : otherSpeed * gain(otherAngle!);
    const go = distance !== null && vmg > 0;
    return {
      vmg,
      share: g * 100,
      across: clean(speed * Math.sin(radians(angle))),
      tack: toward === 'mark' || g <= 0 ? null : 2 * (toward === 'upwind' ? angle : 180 - angle),
      sailed: go ? distance / g : null,
      time: go ? duration((distance / vmg) * 60) : null,
      otherVmg: other,
      better:
        other === null
          ? null
          : Math.abs(other - vmg) < 1e-9
            ? 'Both equal'
            : other > vmg
              ? 'The other heading'
              : 'The first heading',
    };
  },
  examples: [
    {
      title: 'Pinching or footing upwind',
      inputs: { speed: 6, angle: 42, otherSpeed: 6.6, otherAngle: 48, distance: 5 },
      outputs: {
        vmg: 4.458868953,
        otherVmg: 4.416262002,
        better: 'The first heading',
        tack: 84,
        sailed: 6.728163648,
      },
    },
    {
      title: 'Downwind angles',
      inputs: { toward: 'downwind', speed: 8, angle: 150, otherSpeed: 9.5, otherAngle: 140 },
      outputs: { vmg: 6.92820323, tack: 60, better: 'The other heading' },
    },
    {
      title: 'Reaching toward a mark',
      inputs: { toward: 'mark', speed: 8, angle: 60, distance: 6 },
      outputs: { vmg: 4, sailed: 12, time: '1 h 30 min', tack: null },
    },
  ],
});

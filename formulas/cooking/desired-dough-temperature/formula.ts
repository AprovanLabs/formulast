import { defineFormula, f } from 'formulast';
import { toC, unitsField, us } from '../_shared/cooking-expansion';

export default defineFormula({
  title: 'Desired dough temperature',
  summary: 'Finds the water temperature that brings bread dough to its target after mixing.',
  about:
    'Dough ferments at a predictable pace when it leaves the mixer at the same temperature every time, often 24–26 °C (75–78 °F). Water is the one ingredient whose temperature is easy to change. The formula multiplies the target by the number of factors, three for a straight dough or four with a preferment, and subtracts the ones you can’t control. The friction factor is the allowance for heat from mixing: roughly 3–4 °C (6–8 °F) by hand and 12–13 °C (22–24 °F) in a stand mixer. Measure your own from a trial batch. The method is approximate, especially for small batches in very warm or cold rooms.',
  tags: [
    'ddt',
    'dough temperature',
    'water temperature',
    'friction factor',
    'bread',
    'baking',
    'sourdough',
    'what water temperature for dough',
  ],
  equation:
    'water = 3 × target − room − flour − friction\nwith preferment: water = 4 × target − room − flour − preferment − friction\nfriction = 3 × actual − room − flour − water',
  sources: [
    {
      title: 'King Arthur Baking, Desired Dough Temperature (professional reference)',
      url: 'https://www.kingarthurbaking.com/pro/reference/dough-temperature',
    },
    {
      title: 'King Arthur Baking, Desired dough temperature',
      url: 'https://www.kingarthurbaking.com/blog/2018/05/29/desired-dough-temperature',
    },
  ],
  inputs: {
    units: unitsField('°C', '°F'),
    mode: f.choice({
      label: 'Find',
      default: 'water',
      options: { water: 'Water temperature', friction: 'Friction factor of my mixer' },
    }),
    dough: f.number({
      label: 'Dough temperature',
      unit: '°C',
      min: 15,
      max: 35,
      default: 25,
      follows: us('°F', { min: 59, max: 95, default: 77 }),
      help: 'The target, or the temperature measured after mixing when finding the friction factor.',
    }),
    room: f.number({
      label: 'Room temperature',
      unit: '°C',
      min: 0,
      max: 45,
      follows: us('°F', { min: 32, max: 113 }),
    }),
    flour: f.number({
      label: 'Flour temperature',
      unit: '°C',
      min: -20,
      max: 45,
      follows: us('°F', { min: -4, max: 113 }),
    }),
    friction: f.number({
      label: 'Friction factor',
      unit: '°C',
      min: 0,
      max: 30,
      default: 12,
      when: { mode: 'water' },
      follows: us('°F', { max: 54, default: 22 }),
      help: 'About 4 °C (7 °F) by hand or 12 °C (22 °F) in a stand mixer.',
    }),
    waterUsed: f.number({
      label: 'Water temperature used',
      unit: '°C',
      min: 0,
      max: 60,
      default: 20,
      when: { mode: 'friction' },
      follows: us('°F', { min: 32, max: 140, default: 68 }),
    }),
    preferment: f.optional(
      f.number({
        label: 'Preferment temperature',
        unit: '°C',
        min: 0,
        max: 45,
        follows: us('°F', { min: 32, max: 113 }),
        help: 'Leave empty for a dough without a starter or preferment.',
      }),
    ),
  },
  outputs: {
    water: f.optional(
      f.number({ label: 'Water temperature', unit: '°C', decimals: 1, follows: us('°F') }),
    ),
    measuredFriction: f.optional(
      f.number({ label: 'Friction factor', unit: '°C', decimals: 1, follows: us('°F') }),
    ),
    total: f.number({ label: 'Total temperature factor', decimals: 1 }),
    factors: f.integer({ label: 'Factors' }),
    advice: f.optional(f.text({ label: 'Note' })),
  },
  compute: (i) => {
    const factors = i.preferment === null ? 3 : 4;
    const total = i.dough * factors;
    const rest = total - i.room - i.flour - (i.preferment ?? 0);
    if (i.mode === 'friction') {
      const measuredFriction = rest - i.waterUsed;
      return {
        water: null,
        measuredFriction,
        total,
        factors,
        advice:
          measuredFriction < 0
            ? 'A negative factor suggests heat loss or a misread thermometer. Try another batch.'
            : null,
      };
    }
    const water = rest - i.friction;
    const c = i.units === 'us' ? toC(water) : water;
    return {
      water,
      measuredFriction: null,
      total,
      factors,
      advice:
        c < 2
          ? 'Colder than liquid water allows. Chill the flour or replace part of the water with ice.'
          : c > 45
            ? 'Hot enough to harm yeast on contact. Warm the flour or the room instead.'
            : null,
    };
  },
  examples: [
    {
      title: 'Stand mixer, straight dough',
      inputs: { units: 'us', dough: 78, room: 72, flour: 71, friction: 22 },
      outputs: { water: 69, total: 234, factors: 3, advice: null },
    },
    {
      title: 'With a preferment',
      inputs: { units: 'us', dough: 75, room: 68, flour: 68, preferment: 71, friction: 26 },
      outputs: { water: 67, total: 300, factors: 4 },
    },
    {
      title: 'Hand mixing in Celsius',
      inputs: { dough: 25, room: 21, flour: 20, friction: 4 },
      outputs: { water: 30, total: 75 },
    },
    {
      title: 'Measuring the friction factor',
      inputs: { units: 'us', mode: 'friction', dough: 78, room: 73, flour: 71, waterUsed: 66 },
      outputs: { measuredFriction: 24, water: null },
    },
    {
      title: 'Friction factor with a preferment',
      inputs: {
        units: 'us',
        mode: 'friction',
        dough: 80,
        room: 68,
        flour: 68,
        waterUsed: 85,
        preferment: 71,
      },
      outputs: { measuredFriction: 28 },
    },
  ],
});

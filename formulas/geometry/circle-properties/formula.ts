import { check, defineFormula, f } from 'formulast';
import { labels, out } from '../_shared/geo';

export default defineFormula({
  title: 'Circle area and circumference',
  summary: 'Finds every measure of a circle from its radius, diameter, circumference, or area.',
  about:
    'Pick the one measurement you know and the rest follow. Lengths come back in the unit you used and the area in that unit squared. The inscribed square is the largest that fits inside the circle, handy when cutting round or square stock.',
  tags: [
    'circle',
    'radius',
    'diameter',
    'circumference',
    'area of a circle',
    'pi',
    'perimeter',
    'how to find the area of a circle',
  ],
  equation: 'd = 2r\nC = 2πr\nA = πr²\ninscribed square side = r√2',
  headline: { known: { area: 'radius' } },
  inputs: {
    known: f.choice({
      label: 'I know the',
      default: 'radius',
      options: {
        radius: 'Radius',
        diameter: 'Diameter',
        circumference: 'Circumference',
        area: 'Area',
      },
    }),
    value: f.number({
      label: 'Measurement',
      min: 1e-9,
      max: 1e18,
      follows: labels('known', {
        radius: 'Radius',
        diameter: 'Diameter',
        circumference: 'Circumference',
        area: 'Area',
      }),
    }),
  },
  outputs: {
    area: out('Area'),
    circumference: out('Circumference'),
    radius: out('Radius'),
    diameter: out('Diameter'),
    squareSide: out('Side of inscribed square'),
  },
  compute: ({ known, value: v }) => {
    const r =
      known === 'radius'
        ? v
        : known === 'diameter'
          ? v / 2
          : known === 'circumference'
            ? v / (2 * Math.PI)
            : Math.sqrt(v / Math.PI);
    check(r <= 1e12, 'That circle is too large. Use a bigger unit.', 'value');
    return {
      area: Math.PI * r * r,
      circumference: 2 * Math.PI * r,
      radius: r,
      diameter: 2 * r,
      squareSide: r * Math.SQRT2,
    };
  },
  examples: [
    {
      title: 'Round table',
      inputs: { known: 'diameter', value: 1.2 },
      outputs: { radius: 0.6, area: 1.130973355, circumference: 3.769911184 },
    },
    {
      title: 'From a circumference of 100',
      inputs: { known: 'circumference', value: 100 },
      outputs: { radius: 15.91549431, area: 795.7747155 },
    },
    {
      title: 'From an area of 50',
      inputs: { known: 'area', value: 50 },
      outputs: { radius: 3.989422804, squareSide: 5.641895835 },
    },
    {
      title: 'From a radius of 5',
      inputs: { known: 'radius', value: 5 },
      outputs: { diameter: 10, area: 78.53981634, circumference: 31.41592654 },
    },
  ],
});

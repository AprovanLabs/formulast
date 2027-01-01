import { defineFormula, f } from 'formulast';
import { num, out } from '../_shared/fields';
import { inFeet, lengthUnit, SURVEY_CAUTION } from '../_shared/survey';

export default defineFormula({
  title: 'Combined scale factor',
  summary: 'Converts between ground and grid distances with the combined scale factor.',
  about:
    'A distance measured on the ground shrinks when reduced to the ellipsoid and then changes again when projected onto a grid such as State Plane or UTM. The combined factor is the product of the two. Use ellipsoid height, which is orthometric elevation plus geoid height; across the conterminous US the geoid lies below the ellipsoid, so N is negative. Take the grid scale factor for your location from the projection or a geodetic tool. One factor serves a small site; long lines need factors averaged along them.',
  tags: [
    'combined scale factor',
    'combined factor',
    'ground to grid',
    'grid to ground',
    'elevation factor',
    'state plane',
    'utm',
    'surveying',
    'geodesy',
  ],
  equation:
    'elevation factor = R ÷ (R + h), h = H + N\ncombined factor = elevation factor × grid scale factor\ngrid = ground × combined factor\nground = grid ÷ combined factor',
  sources: [
    {
      title: 'Stem, NOAA Manual NOS NGS 5: State Plane Coordinate System of 1983',
      url: 'https://www.ngs.noaa.gov/PUBS_LIB/ManualNOSNGS5.pdf',
    },
  ],
  caution: SURVEY_CAUTION,
  inputs: {
    unit: lengthUnit,
    direction: f.choice({
      label: 'Convert',
      options: { toGrid: 'Ground to grid', toGround: 'Grid to ground' },
      default: 'toGrid',
    }),
    distance: num('Distance to convert', 'm', 0.001, 1e6, { follows: inFeet }),
    height: num('Orthometric elevation H', 'm', -2000, 30000, { follows: inFeet }),
    geoid: num('Geoid height N', 'm', -400, 400, {
      default: 0,
      follows: inFeet,
      help: 'Negative where the geoid is below the ellipsoid. Leave 0 if H is already an ellipsoid height.',
    }),
    scale: num('Grid scale factor', '', 0.99, 1.01, { step: 0.00001 }),
    radius: num('Mean earth radius R', 'm', 6.3e6, 6.4e6, {
      default: 6371000,
      advanced: true,
      follows: { unit: { ft: { unit: 'ft', min: 2.06e7, max: 2.1e7, default: 20906000 } } },
    }),
  },
  outputs: {
    grid: out('Grid distance', 'm', { decimals: 4, follows: inFeet }),
    ground: out('Ground distance', 'm', { decimals: 4, follows: inFeet }),
    combined: out('Combined factor', '', { decimals: 8 }),
    elevationFactor: out('Elevation factor', '', { decimals: 8 }),
    inverse: out('Grid-to-ground multiplier', '', { decimals: 8 }),
    ppm: out('Scale change', 'ppm', { decimals: 1 }),
    difference: out('Grid minus ground', 'm', { decimals: 4, follows: inFeet }),
    ellipsoid: out('Ellipsoid height h', 'm', { decimals: 3, follows: inFeet }),
  },
  headline: { direction: { toGround: 'ground' } },
  compute: ({ direction, distance, height, geoid, scale, radius }) => {
    const h = height + geoid;
    const ef = radius / (radius + h);
    const cf = ef * scale;
    const toGrid = direction === 'toGrid';
    const ground = toGrid ? distance : distance / cf;
    const grid = toGrid ? distance * cf : distance;
    return {
      grid,
      ground,
      combined: cf,
      elevationFactor: ef,
      inverse: 1 / cf,
      ppm: (cf - 1) * 1e6,
      difference: grid - ground,
      ellipsoid: h,
    };
  },
  examples: [
    {
      title: 'Ground to grid at 1,600 m',
      inputs: { distance: 500, height: 1600, geoid: -17, scale: 0.99996 },
      outputs: { combined: 0.99971160203, grid: 499.855801015, ppm: -288.39796987 },
      tolerance: 1e-7,
    },
    {
      title: 'Grid to ground in feet',
      inputs: {
        unit: 'ft',
        direction: 'toGround',
        distance: 1000,
        height: 800,
        geoid: -100,
        scale: 1.0001,
      },
      outputs: { combined: 1.000066514562, ground: 999.933489862 },
      tolerance: 1e-7,
    },
    {
      title: 'On the ellipsoid at UTM central meridian',
      inputs: { distance: 1000, height: 0, scale: 0.9996 },
      outputs: { grid: 999.6, difference: -0.4 },
      tolerance: 1e-6,
    },
  ],
});

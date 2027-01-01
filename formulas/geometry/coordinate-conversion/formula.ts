import { check, defineFormula, degrees, f, radians } from 'formulast';
import { bearing, clean, labels, MAX, out } from '../_shared/geo';

const angleOut = (label: string) =>
  f.number({ label, unit: '°', follows: { unit: { rad: { unit: 'rad' } } } });

export default defineFormula({
  title: 'Polar and spherical coordinates',
  summary: 'Converts a point between Cartesian, polar, cylindrical, and spherical coordinates.',
  about:
    'Choose the system you are starting from and enter its values. For a 2D polar conversion, use cylindrical coordinates and leave z at 0. The azimuth is measured counterclockwise from the positive x axis. By default the second spherical angle is the inclination down from the positive z axis, the convention in physics and ISO 80000-2; switch to elevation for the angle up from the xy plane. Textbooks swap the letters θ and φ, so the angles are named in words here.',
  tags: [
    'polar coordinates',
    'cartesian to polar',
    'rectangular to polar',
    'spherical coordinates',
    'cylindrical coordinates',
    'coordinate conversion',
    'azimuth',
    'how to convert polar coordinates',
  ],
  equation:
    'cylindrical: ρ = √(x² + y²), azimuth = atan2(y, x)\nspherical: r = √(x² + y² + z²), inclination = acos(z ÷ r)\nx = r sin(incl) cos(az), y = r sin(incl) sin(az), z = r cos(incl)',
  headline: { from: { cartesian: 'rho' } },
  inputs: {
    from: f.choice({
      label: 'Convert from',
      default: 'cartesian',
      options: {
        cartesian: 'Cartesian',
        cylindrical: 'Polar or cylindrical',
        spherical: 'Spherical',
      },
    }),
    first: f.number({
      label: 'First value',
      min: -MAX,
      max: MAX,
      follows: {
        from: {
          cartesian: { label: 'x' },
          cylindrical: { label: 'Radius (ρ)', min: 0 },
          spherical: { label: 'Radius (r)', min: 0 },
        },
      },
    }),
    second: f.number({
      label: 'Second value',
      min: -MAX,
      max: MAX,
      follows: labels('from', { cartesian: 'y', cylindrical: 'Azimuth', spherical: 'Azimuth' }),
    }),
    third: f.number({
      label: 'Third value',
      min: -MAX,
      max: MAX,
      default: 0,
      follows: {
        from: {
          cartesian: { label: 'z', help: 'Leave 0 for 2D.' },
          cylindrical: { label: 'z', help: 'Leave 0 for 2D.' },
          spherical: { label: 'Polar angle' },
        },
      },
    }),
    unit: f.choice({
      label: 'Angles in',
      default: 'deg',
      options: { deg: 'Degrees', rad: 'Radians' },
    }),
    polar: f.choice({
      label: 'Polar angle measured',
      default: 'inclination',
      options: {
        inclination: 'Down from the z axis (inclination)',
        elevation: 'Up from the xy plane (elevation)',
      },
      advanced: true,
    }),
  },
  outputs: {
    x: out('x'),
    y: out('y'),
    z: out('z'),
    rho: out('Cylindrical radius (ρ)'),
    azimuth: angleOut('Azimuth'),
    r: out('Spherical radius (r)'),
    polarAngle: angleOut('Polar angle'),
  },
  compute: ({ from, first, second, third, unit, polar }) => {
    const toRad = (v: number) => (unit === 'deg' ? radians(v) : v);
    const back = (v: number) => (unit === 'deg' ? degrees(v) : v);
    const elev = polar === 'elevation';
    let x = first;
    let y = second;
    let z = third;
    if (from !== 'cartesian') {
      check(first >= 0, 'The radius can’t be negative.', 'first');
      const az = toRad(second);
      let rho = first;
      if (from === 'spherical') {
        const p = toRad(third);
        const incl = elev ? Math.PI / 2 - p : p;
        check(
          incl >= -1e-12 && incl <= Math.PI + 1e-12,
          elev
            ? 'Elevation must be between −90° and 90°.'
            : 'Inclination must be between 0° and 180°.',
          'third',
        );
        rho = clean(first * Math.sin(incl), first);
        z = clean(first * Math.cos(incl), first);
      }
      x = clean(rho * Math.cos(az), first);
      y = clean(rho * Math.sin(az), first);
    }
    const rho = Math.hypot(x, y);
    const r = Math.hypot(rho, z);
    const azDeg = bearing(y, x);
    const incl = r === 0 ? 0 : Math.atan2(rho, z);
    return {
      x,
      y,
      z,
      rho,
      azimuth: unit === 'deg' ? azDeg : radians(azDeg),
      r,
      polarAngle: back(elev ? (r === 0 ? 0 : Math.atan2(z, rho)) : incl),
    };
  },
  examples: [
    {
      title: 'Cartesian to spherical',
      inputs: { first: 1, second: 2, third: 2 },
      outputs: { r: 3, rho: 2.236067977, azimuth: 63.43494882, polarAngle: 48.1896851 },
    },
    {
      title: 'Polar to Cartesian',
      inputs: { from: 'cylindrical', first: 10, second: 150, third: 0 },
      outputs: { x: -8.660254038, y: 5, z: 0 },
    },
    {
      title: 'Third quadrant in radians',
      inputs: { first: -3, second: -3, unit: 'rad', third: 0 },
      outputs: { azimuth: 3.926990817, rho: 4.242640687 },
    },
    {
      title: 'Spherical to Cartesian',
      inputs: { from: 'spherical', first: 4, second: 30, third: 60 },
      outputs: { x: 3, y: 1.732050808, z: 2, rho: 3.464101615 },
    },
    {
      title: 'Using elevation',
      inputs: { from: 'spherical', first: 2, second: 90, third: -30, polar: 'elevation' },
      outputs: { x: 0, y: 1.732050808, z: -1, polarAngle: -30 },
    },
  ],
  refusals: [
    {
      inputs: { from: 'spherical', first: 1, second: 0, third: 200 },
      message: 'between 0° and 180°',
    },
  ],
});

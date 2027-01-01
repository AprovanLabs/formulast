import { check, defineFormula, degrees, f, radians } from 'formulast';
import { angle, maybeLength, out } from '../_shared/geo';

export default defineFormula({
  title: 'Circular arc and segment',
  summary:
    'Works out arc length, chord, sagitta, and segment area from any two circle measurements.',
  about:
    'Fill in exactly two of the four measurements. The sagitta is the height of the arc above the middle of its chord. Giving only the chord and sagitta recovers the radius of a curve, which is useful for arches, lenses, and broken round parts. A chord alone can’t tell a small arc from the rest of the circle, so combinations of chord with radius or angle assume the smaller arc, at most a half circle.',
  tags: [
    'arc length',
    'chord length',
    'sagitta',
    'circular segment',
    'sector area',
    'central angle',
    'radius from chord',
    'circle',
    'how to find arc length',
  ],
  equation:
    'arc = rθ\nchord = 2r sin(θ/2)\nsagitta = r(1 − cos(θ/2))\nsegment area = r²(θ − sin θ)/2\nr = c²/8h + h/2',
  solve: { inputs: ['radius', 'angle', 'chord', 'sagitta'], count: 2 },
  inputs: {
    radius: maybeLength('Radius'),
    angle: f.optional(f.number({ label: 'Central angle', unit: '°', min: 0.001, max: 359.999 })),
    chord: maybeLength('Chord length'),
    sagitta: maybeLength('Sagitta (arc height)'),
  },
  outputs: {
    arc: out('Arc length'),
    r: out('Radius'),
    theta: angle('Central angle'),
    c: out('Chord length'),
    h: out('Sagitta'),
    segmentArea: out('Segment area'),
    sectorArea: out('Sector area'),
  },
  compute: ({ radius, angle: deg, chord, sagitta }) => {
    const given = [radius, deg, chord, sagitta].filter((v) => v !== null).length;
    check(
      given === 2,
      `Fill in exactly two measurements. ${given} ${given === 1 ? 'is' : 'are'} filled in.`,
    );
    let r = radius ?? 0;
    let t = deg === null ? 0 : radians(deg);
    if (radius !== null && chord !== null) {
      check(chord <= 2 * r, 'The chord can’t be longer than the diameter.', 'chord');
      t = 2 * Math.asin(chord / (2 * r));
    } else if (radius !== null && sagitta !== null) {
      check(sagitta < 2 * r, 'The sagitta must be less than the diameter.', 'sagitta');
      t = 4 * Math.asin(Math.sqrt(sagitta / (2 * r)));
    } else if (deg !== null && chord !== null) r = chord / (2 * Math.sin(t / 2));
    else if (deg !== null && sagitta !== null) r = sagitta / (2 * Math.sin(t / 4) ** 2);
    else if (chord !== null && sagitta !== null) {
      r = (chord * chord) / (8 * sagitta) + sagitta / 2;
      t = 4 * Math.atan((2 * sagitta) / chord);
    }
    check(t > 1e-9 && t < 2 * Math.PI - 1e-9, 'That arc is too close to flat or to a full circle.');
    // θ − sin θ loses digits for small angles, so use its series there.
    const lens = t < 0.01 ? (t ** 3 / 6) * (1 - (t * t) / 20 + t ** 4 / 840) : t - Math.sin(t);
    return {
      arc: r * t,
      r,
      theta: degrees(t),
      c: 2 * r * Math.sin(t / 2),
      h: 2 * r * Math.sin(t / 4) ** 2,
      segmentArea: (r * r * lens) / 2,
      sectorArea: (r * r * t) / 2,
    };
  },
  examples: [
    {
      title: 'Radius of an arch from its span and rise',
      inputs: { chord: 8, sagitta: 2 },
      outputs: { r: 5, theta: 106.2602047, arc: 9.27295218, segmentArea: 11.18238045 },
    },
    {
      title: 'Quarter circle',
      inputs: { radius: 10, angle: 90 },
      outputs: {
        arc: 15.70796327,
        c: 14.14213562,
        h: 2.928932188,
        segmentArea: 28.53981634,
        sectorArea: 78.53981634,
      },
    },
    {
      title: 'More than a half circle',
      inputs: { radius: 4, sagitta: 6 },
      outputs: { theta: 240, c: 6.92820323, segmentArea: 40.43852487 },
    },
    {
      title: 'From angle and chord',
      inputs: { angle: 60, chord: 7 },
      outputs: { r: 7, arc: 7.330382858 },
    },
  ],
  refusals: [
    { inputs: { radius: 5 }, message: 'exactly two' },
    { inputs: { radius: 5, chord: 11 }, message: 'diameter' },
  ],
});

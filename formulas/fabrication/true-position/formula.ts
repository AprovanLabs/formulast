import { check, clamp, defineFormula, f } from 'formulast';
import { length, lengthOut, need, unitsField } from '../_shared/shop';

const sized = { modifier: ['mmc', 'lmc'] };

export default defineFormula({
  title: 'True position',
  summary: 'Works out the position error of a hole or pin and any bonus tolerance from its size.',
  about:
    'Checks one feature against a diametral position tolerance in GD&T. Enter how far the measured center lies from its basic location. With a maximum (MMC) or least (LMC) material condition modifier, the amount the size departs from that limit is added as bonus tolerance. A feature whose size is outside its limits fails whatever its position. The check covers a single two-axis measurement. It leaves out axis tilt along the depth, datum shift from MMB or LMB, projected zones, and composite tolerances.',
  tags: [
    'position tolerance',
    'gd&t',
    'bonus tolerance',
    'mmc',
    'maximum material condition',
    'virtual condition',
    'inspection',
    'how to calculate true position',
  ],
  equation:
    'position = 2 × √(Δx² + Δy²)\nbonus = |size − MMC| or |size − LMC|\nallowed = tolerance + bonus\nvirtual condition, MMC: hole MMC − tolerance, pin MMC + tolerance\nvirtual condition, LMC: hole LMC + tolerance, pin LMC − tolerance',
  sources: [
    {
      title: 'GD&T Basics: True Position Calculator',
      url: 'https://www.gdandtbasics.com/true-position-calculator/',
    },
    { title: 'ASME Y14.5, Dimensioning and Tolerancing' },
  ],
  inputs: {
    units: unitsField(),
    dx: length('X deviation', -100, 100),
    dy: length('Y deviation', -100, 100),
    tolerance: length('Position tolerance (diameter)', 0, 100),
    modifier: f.choice({
      label: 'Material condition',
      default: 'rfs',
      options: { rfs: 'None (RFS)', mmc: 'Maximum (MMC)', lmc: 'Least (LMC)' },
    }),
    feature: f.choice({
      label: 'Feature',
      default: 'hole',
      options: { hole: 'Hole or slot (internal)', pin: 'Pin or boss (external)' },
      when: sized,
    }),
    minSize: f.optional(length('Smallest allowed size', 0.01, 10000, { when: sized })),
    maxSize: f.optional(length('Largest allowed size', 0.01, 10000, { when: sized })),
    size: f.optional(length('Measured size', 0.01, 10000, { when: sized })),
  },
  outputs: {
    position: lengthOut('Position error (diameter)', 4),
    verdict: f.text({ label: 'Result' }),
    bonus: lengthOut('Bonus tolerance', 4),
    allowed: lengthOut('Total allowed tolerance', 4),
    used: f.optional(f.percent({ label: 'Share of tolerance used', decimals: 1 })),
    radial: lengthOut('Radial offset', 4),
    virtual: f.optional(lengthOut('Virtual condition', 4)),
  },
  compute: ({ dx, dy, tolerance, modifier, feature, minSize, maxSize, size }) => {
    const radial = Math.hypot(dx, dy);
    const position = 2 * radial;
    let bonus = 0;
    let virtual: number | null = null;
    let sizeOk = true;
    if (modifier !== 'rfs') {
      const lo = need(minSize, 'minSize', 'smallest allowed size');
      const hi = need(maxSize, 'maxSize', 'largest allowed size');
      const s = need(size, 'size', 'measured size');
      check(hi >= lo, 'The largest size must be at least the smallest.', 'maxSize');
      const eps = 1e-9 * Math.max(1, hi);
      sizeOk = s >= lo - eps && s <= hi + eps;
      const hole = feature === 'hole';
      const mmc = modifier === 'mmc';
      // The reference limit is the lower one for a hole at MMC or a pin at LMC.
      const fromLow = hole === mmc;
      const ref = fromLow ? lo : hi;
      bonus = sizeOk ? clamp(Math.abs(s - ref), 0, hi - lo) : 0;
      virtual = fromLow ? ref - tolerance : ref + tolerance;
    }
    const allowed = tolerance + bonus;
    const ok = position <= allowed + 1e-9 * Math.max(1, allowed);
    return {
      position,
      verdict: !sizeOk
        ? 'Fails: size is outside its limits'
        : ok
          ? 'Within position tolerance'
          : 'Outside position tolerance',
      bonus,
      allowed,
      used: allowed > 0 ? (100 * position) / allowed : null,
      radial,
      virtual,
    };
  },
  examples: [
    {
      title: 'Clearance hole at MMC',
      inputs: {
        dx: 0.06,
        dy: -0.08,
        tolerance: 0.15,
        modifier: 'mmc',
        minSize: 10,
        maxSize: 10.2,
        size: 10.1,
      },
      outputs: {
        position: 0.2,
        bonus: 0.1,
        allowed: 0.25,
        used: 80,
        virtual: 9.85,
        verdict: 'Within position tolerance',
      },
    },
    {
      title: 'Same hole regardless of size',
      inputs: { dx: 0.06, dy: -0.08, tolerance: 0.15 },
      outputs: {
        position: 0.2,
        bonus: 0,
        allowed: 0.15,
        radial: 0.1,
        verdict: 'Outside position tolerance',
      },
    },
    {
      title: 'Inch hole at MMC',
      inputs: {
        units: 'us',
        dx: 0.001,
        dy: -0.002,
        tolerance: 0.002,
        modifier: 'mmc',
        minSize: 0.246,
        maxSize: 0.254,
        size: 0.252,
      },
      outputs: { position: 0.004472135955, bonus: 0.006, allowed: 0.008, virtual: 0.244 },
      tolerance: 1e-7,
    },
    {
      title: 'Pin at LMC',
      inputs: {
        dx: 0.05,
        dy: 0.12,
        tolerance: 0.2,
        modifier: 'lmc',
        feature: 'pin',
        minSize: 8,
        maxSize: 8.1,
        size: 8.04,
      },
      outputs: {
        position: 0.26,
        bonus: 0.04,
        allowed: 0.24,
        virtual: 7.8,
        verdict: 'Outside position tolerance',
      },
    },
    {
      title: 'Oversized hole',
      inputs: {
        dx: 0.01,
        dy: 0,
        tolerance: 0.1,
        modifier: 'mmc',
        minSize: 10,
        maxSize: 10.2,
        size: 10.25,
      },
      outputs: { bonus: 0, allowed: 0.1, verdict: 'Fails: size is outside its limits' },
    },
  ],
  refusals: [{ inputs: { dx: 0, dy: 0, tolerance: 0.1, modifier: 'mmc' }, message: 'smallest' }],
});

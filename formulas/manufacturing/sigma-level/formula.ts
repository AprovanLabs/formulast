import { check, defineFormula, f } from 'formulast';
import { normIsf, normSf } from '../_shared/dist';

export default defineFormula({
  title: 'Sigma level',
  summary: 'Converts between defect counts, DPMO, yield, and the Six Sigma process level.',
  about:
    'Give any one of defect count, defects per million opportunities, yield, or sigma level to get the rest. The sigma level is the point on the standard normal curve that leaves the observed defect rate in one tail. By Six Sigma convention 1.5 is added to allow for long-term drift of the mean, which is why six sigma corresponds to 3.4 defects per million. Turn the shift off for the plain z score. An opportunity is one way a unit can fail a requirement, so adding opportunities raises the level without improving anything.',
  tags: [
    'sigma level',
    'dpmo',
    'six sigma',
    'defects per million',
    'process sigma',
    'z bench',
    '1.5 sigma shift',
    'yield to sigma',
  ],
  equation:
    'DPMO = defects ÷ (units × opportunities per unit) × 1,000,000\nyield = 1 − DPMO ÷ 1,000,000\nsigma level = z + 1.5, where P(Z > z) = defect rate',
  headline: 'lead',
  solve: { inputs: ['defects', 'dpmoIn', 'yieldIn', 'sigmaIn'], count: 1 },
  inputs: {
    defects: f.optional(f.integer({ label: 'Defects found', min: 0, max: 1e12 })),
    dpmoIn: f.optional(f.number({ label: 'DPMO', min: 0.001, max: 999999 })),
    yieldIn: f.optional(f.percent({ label: 'Yield', min: 0.0001, max: 99.9999999 })),
    sigmaIn: f.optional(f.number({ label: 'Sigma level', min: -3, max: 9 })),
    units: f.integer({
      label: 'Units inspected',
      min: 1,
      max: 1e12,
      default: 1000,
      help: 'Used with a defect count.',
    }),
    opportunities: f.integer({
      label: 'Opportunities per unit',
      min: 1,
      max: 1e6,
      default: 1,
      help: 'Used with a defect count.',
    }),
    shift: f.boolean({ label: 'Include the 1.5σ shift', default: true }),
  },
  outputs: {
    level: f.number({ label: 'Sigma level', decimals: 2 }),
    dpmo: f.number({ label: 'Defects per million opportunities', unit: 'DPMO', decimals: 1 }),
    yieldPct: f.percent({ label: 'Yield', decimals: 4 }),
    z: f.number({ label: 'Long-term z score', decimals: 2 }),
    lead: f.text({ label: 'Leading result' }),
  },
  compute: (i) => {
    const given = [i.defects, i.dpmoIn, i.yieldIn, i.sigmaIn].filter((v) => v !== null).length;
    check(given === 1, 'Enter exactly one of defects, DPMO, yield, or sigma level.', 'defects');
    const s = i.shift ? 1.5 : 0;
    let p: number;
    let z: number;
    if (i.sigmaIn !== null) {
      z = i.sigmaIn - s;
      p = normSf(z);
    } else {
      if (i.defects !== null) {
        const total = i.units * i.opportunities;
        check(i.defects < total, 'Defects must be fewer than the total opportunities.', 'defects');
        check(
          i.defects > 0,
          'With no defects the sigma level is unbounded. Inspect more units or enter a DPMO.',
          'defects',
        );
        p = i.defects / total;
      } else p = i.dpmoIn !== null ? i.dpmoIn / 1e6 : (100 - i.yieldIn!) / 100;
      z = normIsf(p);
    }
    return {
      level: z + s,
      dpmo: p * 1e6,
      yieldPct: 100 * (1 - p),
      z,
      lead: i.sigmaIn !== null ? 'dpmo' : 'level',
    };
  },
  examples: [
    {
      title: 'From an inspection count',
      inputs: { defects: 270, units: 1000, opportunities: 5 },
      outputs: { level: 3.107247892, dpmo: 54000, yieldPct: 94.6 },
    },
    {
      title: 'Six sigma',
      inputs: { sigmaIn: 6 },
      outputs: { dpmo: 3.397673125, yieldPct: 99.99966023 },
    },
    {
      title: 'From DPMO',
      inputs: { dpmoIn: 6210 },
      outputs: { level: 3.999980907, yieldPct: 99.379 },
    },
    {
      title: 'From yield',
      inputs: { yieldIn: 93.3193 },
      outputs: { level: 3.000001554, dpmo: 66807 },
    },
    {
      title: 'Without the shift',
      inputs: { sigmaIn: 3, shift: false },
      outputs: { dpmo: 1349.898032 },
    },
  ],
  refusals: [
    { inputs: { defects: 0 }, message: 'no defects' },
    { inputs: { dpmoIn: 10, sigmaIn: 4 } },
  ],
});

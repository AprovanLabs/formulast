import { defineFormula, f } from 'formulast';
import { chi2Isf } from '../_shared/dist';
import { num, pct } from '../_shared/fields';

export default defineFormula({
  title: 'MTBF and MTTR',
  summary:
    'Estimates mean time between failures, mean repair time, and availability from operating records.',
  about:
    'Maintenance and reliability teams track how long equipment runs between failures (MTBF) and how long each repair takes (MTTR). Count only the hours the equipment was actually operating, summed over every identical unit. Inherent availability is the share of time the equipment is up, ignoring waiting for parts or staff. The confidence interval and the chance of running without failure assume a constant failure rate and observation that ended at a fixed time. With few failures the two-sided interval is wide. With no failures only a lower bound can be given, so it is a one-sided bound at the confidence level you chose. Wear-out failures break the constant-rate assumption.',
  tags: [
    'mtbf',
    'mttr',
    'mean time between failures',
    'mean time to repair',
    'availability',
    'failure rate',
    'reliability',
    'maintenance kpi',
  ],
  equation:
    'MTBF = operating hours ÷ failures\nMTTR = repair hours ÷ failures\navailability = MTBF ÷ (MTBF + MTTR)\nR(t) = e^(−t ÷ MTBF)\nMTBF bounds = 2T ÷ χ²(1 − α/2; 2r + 2) and 2T ÷ χ²(α/2; 2r)\nno failures: lower bound = T ÷ −ln α',
  sources: [
    {
      title: 'NIST/SEMATECH e-Handbook: Constant repair rate (HPP/exponential) model',
      url: 'https://www.itl.nist.gov/div898/handbook/apr/section4/apr451.htm',
    },
  ],
  inputs: {
    hours: f.number({
      label: 'Total operating time',
      unit: 'h',
      min: 0.01,
      max: 1e12,
      help: 'Uptime only, added across all units.',
    }),
    failures: f.integer({ label: 'Failures', min: 0, max: 100000 }),
    repair: f.optional(
      f.number({
        label: 'Total repair time',
        unit: 'h',
        min: 0,
        max: 1e10,
        help: 'Optional. Adds MTTR and availability.',
      }),
    ),
    mission: f.optional(
      f.number({
        label: 'Mission length',
        unit: 'h',
        min: 0.01,
        max: 1e9,
        help: 'Optional. Gives the chance of running this long without a failure.',
      }),
    ),
    level: f.percent({
      label: 'Confidence level',
      min: 50,
      max: 99.9,
      default: 90,
      advanced: true,
    }),
  },
  outputs: {
    mtbf: f.optional(num('MTBF', 'h', 1)),
    mttr: f.optional(num('MTTR', 'h', 2)),
    availability: f.optional(pct('Inherent availability', 2)),
    lower: f.optional(num('MTBF lower bound', 'h', 1)),
    lowerOneSided: f.optional(
      num(
        'MTBF lower bound (one-sided)',
        'h',
        1,
        'With no failures, the true MTBF is at least this at the chosen confidence level.',
      ),
    ),
    upper: f.optional(num('MTBF upper bound', 'h', 1)),
    rate: num('Failures per 1,000 hours', undefined, 3),
    reliability: f.optional(pct('Chance of no failure in the mission', 2)),
  },
  compute: ({ hours, failures: r, repair, mission, level }) => {
    const a = (1 - level / 100) / 2;
    if (r === 0)
      return {
        mtbf: null,
        mttr: null,
        availability: null,
        lower: null,
        lowerOneSided: hours / -Math.log(2 * a),
        upper: null,
        rate: 0,
        reliability: null,
      };
    const mtbf = hours / r;
    const mttr = repair === null ? null : repair / r;
    return {
      mtbf,
      mttr,
      availability: mttr === null ? null : (100 * mtbf) / (mtbf + mttr),
      lower: (2 * hours) / chi2Isf(a, 2 * r + 2),
      lowerOneSided: null,
      upper: (2 * hours) / chi2Isf(1 - a, 2 * r),
      rate: 1000 / mtbf,
      reliability: mission === null ? null : 100 * Math.exp(-mission / mtbf),
    };
  },
  examples: [
    {
      title: 'Packaging line over a year',
      inputs: { hours: 4000, failures: 8, repair: 20, mission: 200 },
      outputs: {
        mtbf: 500,
        mttr: 2.5,
        availability: 99.50248756,
        reliability: 67.0320046,
        lower: 277.110985,
        upper: 1004.8174,
      },
    },
    {
      title: 'NIST factors for 10 failures at 95%',
      inputs: { hours: 1000, failures: 10, level: 95 },
      outputs: { lower: 54.38, upper: 208.53, mttr: null },
      tolerance: 0.01,
    },
    {
      title: 'No failures observed',
      inputs: { hours: 1000, failures: 0, level: 95 },
      outputs: { mtbf: null, lower: null, lowerOneSided: 333.8 },
      tolerance: 0.05,
    },
  ],
});

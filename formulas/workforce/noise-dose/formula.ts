import { check, defineFormula, f, formatNumber, sum } from 'formulast';
import { name, named, num, pct } from '../_shared/common';

const RULES = {
  oshaAction: { level: 90, exchange: 5, floor: 80, k: 16.61 },
  oshaLimit: { level: 90, exchange: 5, floor: 90, k: 16.61 },
  niosh: { level: 85, exchange: 3, floor: 80, k: 10 },
};

export default defineFormula({
  title: 'Noise dose',
  summary:
    'Adds up a day’s noise exposures into a dose and an 8-hour time-weighted average under OSHA or NIOSH criteria.',
  about:
    'List each noise level and how long the worker spends in it, measured without hearing protection. OSHA allows 8 hours at 90 dBA and halves the time for every 5 dB. Its action level setting counts sound from 80 dBA up and calls for a hearing conservation program at a 50% dose; its permissible exposure setting counts from 90 dBA and is exceeded above 100%. OSHA also caps continuous noise at 115 dBA, however brief; louder sound still counts toward the dose. NIOSH recommends 8 hours at 85 dBA with a 3 dB exchange rate, counting sound from 80 dBA. The dose is the same whatever the shift length. This suits steady exposures; a dosimeter is better for noise that varies constantly.',
  tags: [
    'noise exposure',
    'twa',
    'time-weighted average',
    'osha noise',
    'niosh noise',
    'hearing conservation',
    'dba',
    'safety',
    'workplace safety',
  ],
  equation:
    'OSHA: T = 8 ÷ 2^((L − 90) ÷ 5) h, TWA = 16.61 log₁₀(D ÷ 100) + 90\nNIOSH: T = 8 ÷ 2^((L − 85) ÷ 3) h, TWA = 10 log₁₀(D ÷ 100) + 85\nD = 100 × Σ C ÷ T',
  sources: [
    {
      title: 'OSHA, 29 CFR 1910.95 Appendix A, Noise Exposure Computation',
      url: 'https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.95AppA',
    },
    {
      title: 'OSHA Technical Manual, Section III Chapter 5, Noise',
      url: 'https://www.osha.gov/otm/section-3-health-hazards/chapter-5',
    },
    {
      title: 'NIOSH, Criteria for a Recommended Standard: Occupational Noise Exposure (98-126)',
      url: 'https://www.cdc.gov/niosh/docs/98-126/pdfs/CriteriaDoc_98-126.pdf',
    },
  ],
  caution:
    'An estimate from the levels you enter. Compliance decisions need calibrated measurements by a qualified person and the rules that apply to your workplace.',
  headline: 'lead',
  inputs: {
    rule: f.choice({
      label: 'Criteria',
      options: {
        oshaAction: 'OSHA action level (80 dBA threshold)',
        oshaLimit: 'OSHA permissible limit (90 dBA threshold)',
        niosh: 'NIOSH recommended limit',
      },
      default: 'oshaAction',
    }),
    exposures: f.table({
      label: 'Exposures',
      min: 1,
      max: 100,
      columns: {
        task: name('Task or area', { default: '' }),
        level: f.number({ label: 'Level', unit: 'dBA', min: 0, max: 140 }),
        hours: f.number({ label: 'Duration', unit: 'h', min: 0, max: 24, step: 0.25 }),
      },
    }),
  },
  outputs: {
    dose: pct('Noise dose'),
    twa: f.optional(num('8-hour time-weighted average', 1, 'dBA')),
    verdict: f.text({ label: 'Assessment' }),
    duration: num('Total time covered', 2, 'h'),
    projected: f.optional(
      pct('Dose projected to 8 hours', 1, 'Assumes the rest of an 8-hour shift has the same mix.'),
    ),
    breakdown: f.table({
      label: 'By exposure',
      columns: {
        task: f.text({ label: 'Task or area' }),
        allowed: f.optional(
          num('Reference time', 2, 'h', 'Time at this level that makes a 100% dose.'),
        ),
        dose: pct('Dose'),
      },
    }),
    lead: f.text({ label: 'Leading figure' }),
  },
  compute: ({ rule, exposures }) => {
    const r = RULES[rule];
    const duration = sum(exposures.map((e) => e.hours));
    check(duration > 0, 'Enter at least some exposure time.', 'exposures');
    check(duration <= 24 + 1e-9, 'Exposures add up to more than 24 hours.', 'exposures');
    const breakdown = exposures.map((e, i) => {
      const allowed = e.level >= r.floor ? 8 / 2 ** ((e.level - r.level) / r.exchange) : null;
      return {
        task: named(e.task, i, 'Exposure'),
        allowed,
        dose: allowed === null ? 0 : (100 * e.hours) / allowed,
      };
    });
    const dose = sum(breakdown.map((b) => b.dose));
    const twa = dose > 0 ? r.k * Math.log10(dose / 100) + r.level : null;
    const eps = 1e-9;
    let verdict: string;
    if (rule === 'oshaAction')
      verdict =
        dose >= 50 - eps
          ? 'At or above the OSHA action level (50% dose)'
          : 'Below the OSHA action level (50% dose)';
    else if (rule === 'oshaLimit')
      verdict =
        dose > 100 + eps
          ? 'Above the OSHA permissible exposure limit'
          : 'Within the OSHA permissible exposure limit';
    else if (dose >= 100 - eps)
      verdict =
        twa! > 100
          ? 'At or above the NIOSH limit; above 100 dBA NIOSH advises double hearing protection'
          : 'At or above the NIOSH recommended limit';
    else verdict = 'Below the NIOSH recommended limit';
    const over = rule !== 'niosh' && exposures.some((e) => e.level > 115 && e.hours > 0);
    if (over) {
      const [mark, where] =
        rule === 'oshaAction'
          ? ['50% action level', dose >= 50 - eps ? 'at or above' : 'below']
          : ['100% permissible limit', dose > 100 + eps ? 'above' : 'within'];
      verdict = `Exceeds OSHA’s 115 dBA maximum for continuous noise. The dose alone is ${formatNumber(dose, { decimals: 1 })}%, ${where} the ${mark}`;
    }
    return {
      lead: over ? 'verdict' : 'dose',
      dose,
      twa,
      verdict,
      duration,
      projected: duration < 8 ? (dose * 8) / duration : null,
      breakdown,
    };
  },
  examples: [
    {
      title: 'Machine shop shift',
      inputs: {
        exposures: [
          { task: 'Grinding', level: 98, hours: 1.5 },
          { task: 'Press line', level: 92, hours: 3 },
          { task: 'Assembly', level: 86, hours: 2.5 },
          { task: 'Breaks and paperwork', level: 75, hours: 1 },
        ],
      },
      outputs: { dose: 124.26933, twa: 91.567385, duration: 8 },
    },
    {
      title: 'Same shift against the OSHA limit',
      inputs: {
        rule: 'oshaLimit',
        exposures: [
          { task: 'Grinding', level: 98, hours: 1.5 },
          { task: 'Press line', level: 92, hours: 3 },
          { task: 'Assembly', level: 86, hours: 2.5 },
          { task: 'Breaks and paperwork', level: 75, hours: 1 },
        ],
      },
      outputs: {
        dose: 106.320918,
        twa: 90.442137,
        verdict: 'Above the OSHA permissible exposure limit',
      },
    },
    {
      title: 'OSHA manual example',
      inputs: {
        rule: 'oshaLimit',
        exposures: [
          { level: 95, hours: 2 },
          { level: 90, hours: 3 },
          { level: 70, hours: 4 },
        ],
      },
      outputs: { dose: 87.5, twa: 89.036754 },
    },
    {
      title: 'Four hours at 85 dBA under NIOSH',
      inputs: { rule: 'niosh', exposures: [{ level: 85, hours: 4 }] },
      outputs: { dose: 50, twa: 81.9897, projected: 100 },
    },
    {
      title: 'Exactly at the OSHA action level',
      inputs: { exposures: [{ level: 85, hours: 8 }] },
      outputs: { dose: 50, verdict: 'At or above the OSHA action level (50% dose)' },
    },
    {
      title: 'Brief noise above 115 dBA',
      inputs: { rule: 'oshaLimit', exposures: [{ level: 120, hours: 0.05 }] },
      // 120 dBA allows 8 ÷ 64 = 0.125 h.
      outputs: {
        dose: 40,
        lead: 'verdict',
        verdict:
          'Exceeds OSHA’s 115 dBA maximum for continuous noise. The dose alone is 40.0%, within the 100% permissible limit',
      },
    },
    {
      title: 'Quiet office',
      inputs: { exposures: [{ level: 60, hours: 8 }] },
      outputs: { dose: 0, twa: null },
    },
  ],
  refusals: [
    {
      inputs: {
        exposures: [
          { level: 90, hours: 20 },
          { level: 90, hours: 10 },
        ],
      },
      message: 'more than 24',
    },
  ],
});

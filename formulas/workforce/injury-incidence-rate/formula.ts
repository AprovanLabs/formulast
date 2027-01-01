import { check, defineFormula, f } from 'formulast';
import { num } from '../_shared/common';

const count = (label: string, help: string) => f.integer({ label, help, min: 0, max: 1e7 });
const follows = { base: { million: { unit: 'per 1M h' } } };
const rate = (label: string) => f.number({ label, unit: 'per 200k h', decimals: 2, follows });

export default defineFormula({
  title: 'Injury incidence rate',
  summary:
    'Turns recordable injuries and hours worked into TRIR, DART, and lost-time frequency rates.',
  about:
    'Incidence rates scale injury counts to a common number of hours so that workplaces of different sizes can be compared. US practice uses 200,000 hours, about 100 full-time workers for a year; many other countries use 1,000,000. TRIR counts every recordable case. DART counts cases with days away, restricted work, or job transfer. LTIFR counts only cases with days away from work. Count hours actually worked, including overtime, and leave out paid vacation, sick leave, and holidays. In a small workforce a single case swings the rate sharply.',
  tags: [
    'trir',
    'dart rate',
    'ltifr',
    'osha incident rate',
    'total recordable incident rate',
    'lost time injury frequency rate',
    'safety',
    'workplace safety',
  ],
  equation:
    'rate = cases × base ÷ hours worked\nTRIR uses all recordable cases, DART uses days-away, restricted, and transfer cases, LTIFR uses days-away cases\nseverity rate = days away × base ÷ hours worked',
  sources: [
    {
      title:
        'US Bureau of Labor Statistics, How To Compute Your Firm’s Incidence Rate for Safety Management',
      url: 'https://www.bls.gov/iif/overview/compute-nonfatal-incidence-rates.htm',
    },
  ],
  caution:
    'For tracking and comparison. Which cases are recordable is set by OSHA rules or your local regulator, and these rates don’t replace required reporting.',
  inputs: {
    hours: f.number({ label: 'Total hours worked', unit: 'h', min: 1, max: 1e11 }),
    recordable: count(
      'Recordable cases',
      'All recordable injuries and illnesses, including those below.',
    ),
    away: f.integer({ label: 'Cases with days away', min: 0, max: 1e7, default: 0 }),
    restricted: f.integer({
      label: 'Cases with restriction or transfer',
      help: 'Only cases without days away.',
      min: 0,
      max: 1e7,
      default: 0,
    }),
    daysAway: f.optional(
      f.number({ label: 'Total days away from work', unit: 'days', min: 0, max: 1e9 }),
    ),
    base: f.choice({
      label: 'Rate base',
      options: { osha: '200,000 hours', million: '1,000,000 hours' },
      default: 'osha',
    }),
    benchmark: f.optional(
      f.number({ label: 'Benchmark TRIR on the same base', min: 0.01, max: 1e6, advanced: true }),
    ),
  },
  outputs: {
    trir: rate('TRIR'),
    dart: rate('DART rate'),
    ltifr: rate('LTIFR'),
    severity: f.optional(rate('Severity rate')),
    perCase: f.optional(num('Average days away per case', 1, 'days')),
    dartCases: f.integer({ label: 'DART cases' }),
    fte: num('Full-time workers equivalent', 1, 'FTE', 'Hours worked ÷ 2,000.'),
    versus: f.optional(f.percent({ label: 'TRIR against benchmark', decimals: 1 })),
  },
  compute: ({ hours, recordable, away, restricted, daysAway, base, benchmark }) => {
    const dartCases = away + restricted;
    check(
      dartCases <= recordable,
      'Recordable cases must include the days-away and restricted cases.',
      'recordable',
    );
    check(!daysAway || away > 0, 'Days away need at least one case with days away.', 'daysAway');
    const k = (base === 'osha' ? 200000 : 1000000) / hours;
    return {
      trir: recordable * k,
      dart: dartCases * k,
      ltifr: away * k,
      severity: daysAway === null ? null : daysAway * k,
      perCase: daysAway !== null && away > 0 ? daysAway / away : null,
      dartCases,
      fte: hours / 2000,
      versus: benchmark === null ? null : ((recordable * k) / benchmark - 1) * 100,
    };
  },
  examples: [
    {
      title: 'BLS example: 7 cases in 400,000 hours',
      inputs: { hours: 400000, recordable: 7, away: 2, restricted: 1 },
      outputs: { trir: 3.5, dart: 1.5, ltifr: 1, dartCases: 3, fte: 200 },
    },
    {
      title: 'Per million hours',
      inputs: {
        hours: 2500000,
        recordable: 12,
        away: 5,
        restricted: 3,
        daysAway: 60,
        base: 'million',
      },
      outputs: { trir: 4.8, dart: 3.2, ltifr: 2, severity: 24, perCase: 12 },
    },
    {
      title: 'Against an industry benchmark',
      inputs: { hours: 100000, recordable: 1, benchmark: 2.5 },
      outputs: { trir: 2, dart: 0, versus: -20 },
    },
  ],
  refusals: [{ inputs: { hours: 1000, recordable: 1, away: 2 }, message: 'must include' }],
});

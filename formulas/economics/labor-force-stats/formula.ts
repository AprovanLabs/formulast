import { check, defineFormula, f } from 'formulast';
import { pct } from '../_shared/fields';

const count = (label: string, help?: string) => f.number({ label, help, min: 0, max: 1e11 });
const opt = (label: string, help: string) => f.optional(count(label, help));

export default defineFormula({
  title: 'Labor force statistics',
  summary:
    'Calculates the unemployment rate, labor force participation rate, and employment-population ratio.',
  about:
    'The labor force is everyone employed or unemployed, meaning without work, available, and looking. The unemployment rate is a share of the labor force, while participation and the employment ratio are shares of the working-age population. Use one unit for all counts, such as thousands. Add people marginally attached to the labor force and those working part time for economic reasons to get the broader U-5 and U-6 measures used by the US Bureau of Labor Statistics.',
  tags: [
    'unemployment rate',
    'labor force participation rate',
    'employment population ratio',
    'u-6',
    'u-3',
    'underemployment',
    'discouraged workers',
    'how is unemployment calculated',
  ],
  equation:
    'labor force = employed + unemployed\nunemployment rate = unemployed ÷ labor force\nparticipation = labor force ÷ population\nemployment ratio = employed ÷ population\nU-6 = (unemployed + marginally attached + involuntary part time) ÷ (labor force + marginally attached)',
  sources: [
    {
      title: 'US Bureau of Labor Statistics, How the Government Measures Unemployment',
      url: 'https://www.bls.gov/cps/cps_htgm.htm',
    },
  ],
  inputs: {
    employed: count('Employed'),
    unemployed: count('Unemployed', 'Without a job, available, and actively looking.'),
    population: f.number({
      label: 'Working-age population',
      help: 'In the US, civilians aged 16 and over outside institutions.',
      min: 1e-6,
      max: 1e11,
    }),
    attached: opt(
      'Marginally attached',
      'Want work and looked in the past year but not recently. Counted outside the labor force.',
    ),
    partTime: opt(
      'Part time for economic reasons',
      'Employed part time because full-time work is unavailable.',
    ),
  },
  outputs: {
    rate: pct('Unemployment rate', 1),
    participation: pct('Labor force participation rate', 1),
    ratio: pct('Employment-population ratio', 1),
    u5: f.optional(pct('U-5 rate', 1, 'Adds the marginally attached.')),
    u6: f.optional(
      pct('U-6 rate', 1, 'Adds the marginally attached and involuntary part-time workers.'),
    ),
    force: f.number({ label: 'Labor force' }),
    outside: f.number({ label: 'Not in the labor force' }),
  },
  compute: ({ employed: e, unemployed: u, population: p, attached, partTime }) => {
    const force = e + u;
    check(force > 0, 'The labor force must be above zero.', 'employed');
    check(
      force <= p,
      'Employed and unemployed together exceed the working-age population.',
      'population',
    );
    const a = attached ?? 0;
    check(
      force + a <= p,
      'The marginally attached exceed those outside the labor force.',
      'attached',
    );
    check(
      partTime === null || partTime <= e,
      'Part-time workers cannot exceed the employed.',
      'partTime',
    );
    check(
      partTime === null || attached !== null,
      'Enter the marginally attached (or 0) to get the U-6 rate.',
      'attached',
    );
    return {
      rate: (u / force) * 100,
      participation: (force / p) * 100,
      ratio: (e / p) * 100,
      u5: attached === null ? null : ((u + a) / (force + a)) * 100,
      u6: partTime === null ? null : ((u + a + partTime) / (force + a)) * 100,
      force,
      outside: p - force,
    };
  },
  examples: [
    {
      title: 'A national labor market, in thousands',
      inputs: {
        employed: 160000,
        unemployed: 7000,
        population: 268000,
        attached: 1500,
        partTime: 4500,
      },
      outputs: {
        rate: 4.1916,
        participation: 62.3134,
        ratio: 59.7015,
        u5: 5.0445,
        u6: 7.7151,
        force: 167000,
        outside: 101000,
      },
      tolerance: 0.001,
    },
    {
      title: 'A small town',
      inputs: { employed: 900, unemployed: 100, population: 1600 },
      outputs: { rate: 10, participation: 62.5, ratio: 56.25, u6: null },
    },
  ],
  refusals: [{ inputs: { employed: 900, unemployed: 200, population: 1000 }, message: 'exceed' }],
});

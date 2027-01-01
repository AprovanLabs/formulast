import { check, defineFormula, f, sum } from 'formulast';
import { unit } from '../_shared/inference';

const pct = (label: string, help?: string) => f.percent({ label, help });

export default defineFormula({
  title: 'Combined event probability',
  summary:
    'Combines the chances of several events into the chance that all, any, none, or exactly one of them happens.',
  about:
    'List the chance of each event. Independent events don’t influence one another, like separate coin tosses or unrelated machines failing. Mutually exclusive events can’t happen together, like the faces of one die, so their chances add up and can’t pass 100%. For two events that are linked, choose the dependent option and give the chance of the second when the first has happened. The table shows the chance of each number of events occurring.',
  tags: [
    'probability',
    'combined probability',
    'independent events',
    'mutually exclusive',
    'conditional probability',
    'at least one',
    'and or probability',
    'what are the chances of both',
  ],
  equation:
    'independent: P(all) = Π pᵢ; P(none) = Π (1 − pᵢ); P(any) = 1 − P(none)\nmutually exclusive: P(any) = Σ pᵢ\ndependent: P(A and B) = P(A) P(B | A); P(A or B) = P(A) + P(B) − P(A and B)',
  sources: [
    {
      title: 'OpenStax Introductory Statistics 2e, 3.2 Independent and Mutually Exclusive Events',
      url: 'https://openstax.org/books/introductory-statistics-2e/pages/3-2-independent-and-mutually-exclusive-events',
    },
  ],
  inputs: {
    events: f.list({
      label: 'Chance of each event',
      help: 'Percentages, such as 50, 25, 10.',
      of: f.percent({ label: 'Chance', min: 0, max: 100 }),
      min: 2,
      max: 100,
    }),
    relation: f.choice({
      label: 'How the events relate',
      default: 'independent',
      options: {
        independent: 'Independent',
        exclusive: 'Mutually exclusive',
        dependent: 'Two dependent events',
      },
    }),
    given: f.optional(
      f.percent({
        label: 'Chance of the second given the first',
        help: 'P(B | A), where A is the first event listed and B the second.',
        min: 0,
        max: 100,
        when: { relation: 'dependent' },
      }),
    ),
  },
  outputs: {
    all: pct('All occur'),
    any: pct('At least one occurs'),
    none: pct('None occur'),
    one: pct('Exactly one occurs'),
    expected: f.number({ label: 'Expected number of events' }),
    reverse: f.optional(pct('First given the second', 'P(A | B).')),
    counts: f.table({
      label: 'Number of events occurring',
      columns: {
        k: f.integer({ label: 'Events' }),
        exactly: pct('Exactly'),
        atLeast: pct('At least'),
        atMost: pct('At most'),
      },
    }),
  },
  compute: ({ events, relation, given }) => {
    const p = events.map((e) => e / 100);
    const n = p.length;
    const total = sum(p);
    let dist = new Array<number>(n + 1).fill(0);
    let reverse: number | null = null;
    if (relation === 'independent') {
      dist[0] = 1;
      for (let i = 0; i < n; i++) {
        for (let k = i + 1; k > 0; k--) dist[k] = dist[k] * (1 - p[i]) + dist[k - 1] * p[i];
        dist[0] *= 1 - p[i];
      }
    } else if (relation === 'exclusive') {
      check(
        total <= 1 + 1e-12,
        'Mutually exclusive chances can’t add up to more than 100%.',
        'events',
      );
      dist[0] = unit(1 - total);
      dist[1] = unit(total);
    } else {
      check(n === 2, 'List exactly two events for the dependent option.', 'events');
      check(given !== null, 'Enter the chance of the second event given the first.', 'given');
      const [a, b] = p;
      const both = (a * given) / 100;
      const eps = 1e-12;
      check(
        both <= b + eps,
        'The joint chance exceeds the chance of the second event. Lower the conditional chance.',
        'given',
      );
      check(
        a + b - both <= 1 + eps,
        'These events must overlap more than that, or their combined chance passes 100%.',
        'given',
      );
      dist = [unit(1 - a - b + both), unit(a + b - 2 * both), unit(both)];
      reverse = b > 0 ? 100 * unit(both / b) : null;
    }
    dist = dist.map(unit);
    const up = dist.slice();
    for (let k = n - 1; k >= 0; k--) up[k] += up[k + 1];
    let run = 0;
    const counts = dist.map((d, k) => {
      run += d;
      return {
        k,
        exactly: 100 * d,
        atLeast: k === 0 ? 100 : 100 * unit(up[k]),
        atMost: k === n ? 100 : 100 * unit(run),
      };
    });
    return {
      all: 100 * dist[n],
      any: 100 * unit(up[1]),
      none: 100 * dist[0],
      one: 100 * dist[1],
      expected: total,
      reverse,
      counts,
    };
  },
  examples: [
    {
      title: 'Three independent risks',
      inputs: { events: [10, 20, 30] },
      outputs: {
        all: 0.6,
        none: 50.4,
        any: 49.6,
        one: 39.8,
        expected: 0.6,
        counts: [
          { exactly: 50.4 },
          { exactly: 39.8, atMost: 90.2 },
          { exactly: 9.2, atLeast: 9.8 },
          { exactly: 0.6 },
        ],
      },
    },
    {
      title: 'Drawing a heart or a spade',
      inputs: { events: [25, 25], relation: 'exclusive' },
      outputs: { all: 0, any: 50, none: 50, one: 50 },
    },
    {
      title: 'Two aces from a deck',
      inputs: {
        events: [7.6923076923076925, 7.6923076923076925],
        relation: 'dependent',
        given: 5.882352941176471,
      },
      outputs: { all: 0.4524886878, any: 14.9321267, reverse: 5.882352941 },
    },
  ],
  refusals: [
    { inputs: { events: [60, 50], relation: 'exclusive' }, message: '100%' },
    { inputs: { events: [50, 10], relation: 'dependent', given: 50 }, message: 'exceeds' },
  ],
});

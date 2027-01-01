import { check, defineFormula, f } from 'formulast';
import { extra, money, pct, up } from '../_shared/fields';

export default defineFormula({
  title: 'Conversion funnel',
  summary:
    'Calculates step-by-step and overall conversion through a funnel and finds the leakiest step.',
  about:
    'List the stages of a sales or signup funnel in order with the number of people who reached each one. Step conversion compares each stage with the one before it, and overall conversion compares it with the first. Counts should describe the same group of people, so they cannot rise from one stage to the next. Set a goal for the final stage to see how many people must enter at today’s rates.',
  tags: [
    'funnel',
    'conversion rate',
    'sales funnel',
    'drop-off',
    'pipeline',
    'marketing',
    'signup funnel',
    'cro',
    'where do users drop off',
  ],
  equation:
    'step conversion = count ÷ previous count\noverall conversion = count ÷ first count\nentries needed = goal ÷ overall conversion',
  inputs: {
    stages: f.table({
      label: 'Stages in order',
      min: 2,
      max: 15,
      columns: {
        name: f.text({ label: 'Stage', maxLength: 60, default: '' }),
        count: f.integer({ label: 'Count', min: 0, max: 1e12 }),
      },
    }),
    spend: extra('Spend to fill the funnel'),
    goal: f.optional(f.integer({ label: 'Goal for the final stage', min: 1, max: 1e12 })),
  },
  outputs: {
    overall: pct('Overall conversion', 2),
    weakest: f.text({ label: 'Weakest step' }),
    weakestRate: pct('Conversion at the weakest step'),
    costEach: f.optional(money('Cost per final conversion')),
    needed: f.optional(f.integer({ label: 'Entries needed for the goal' })),
    steps: f.table({
      label: 'Stage by stage',
      columns: {
        stage: f.text({ label: 'Stage' }),
        reached: f.integer({ label: 'Count' }),
        step: pct('From previous'),
        ofFirst: pct('From start', 2),
        lost: f.integer({ label: 'Lost' }),
      },
    }),
  },
  compute: ({ stages, spend, goal }) => {
    const first = stages[0].count;
    check(first > 0, 'The first stage needs a count above zero.', 'stages');
    const name = (i: number) => stages[i].name.trim() || `Stage ${i + 1}`;
    let worst = 1;
    let worstRate = Infinity;
    const steps = stages.map((s, i) => {
      const prev = i ? stages[i - 1].count : s.count;
      check(s.count <= prev, `“${name(i)}” has more than the stage before it.`, 'stages');
      const r = prev > 0 ? s.count / prev : 0;
      if (i && prev > 0 && r < worstRate) {
        worst = i;
        worstRate = r;
      }
      return {
        stage: name(i),
        reached: s.count,
        step: r * 100,
        ofFirst: (s.count / first) * 100,
        lost: prev - s.count,
      };
    });
    const last = stages[stages.length - 1].count;
    return {
      overall: (last / first) * 100,
      weakest: `${name(worst - 1)} → ${name(worst)}`,
      weakestRate: worstRate * 100,
      costEach: spend > 0 && last > 0 ? spend / last : null,
      needed: goal !== null && last > 0 ? up((goal * first) / last) : null,
      steps,
    };
  },
  examples: [
    {
      title: 'Free trial funnel',
      inputs: {
        stages: [
          { name: 'Visitors', count: 20000 },
          { name: 'Signups', count: 1600 },
          { name: 'Activated', count: 900 },
          { name: 'Paid', count: 180 },
        ],
        spend: 9000,
        goal: 300,
      },
      outputs: {
        overall: 0.9,
        weakest: 'Visitors → Signups',
        weakestRate: 8,
        costEach: 50,
        needed: 33334,
      },
    },
    {
      title: 'Sales pipeline',
      inputs: {
        stages: [
          { name: 'Leads', count: 500 },
          { name: 'Qualified', count: 300 },
          { name: 'Proposals', count: 120 },
          { name: 'Won', count: 60 },
        ],
        spend: 0,
        goal: null,
      },
      outputs: { overall: 12, weakestRate: 40, costEach: null },
    },
  ],
  refusals: [
    {
      inputs: {
        stages: [
          { name: 'A', count: 10 },
          { name: 'B', count: 20 },
        ],
      },
      message: 'more than',
    },
  ],
});

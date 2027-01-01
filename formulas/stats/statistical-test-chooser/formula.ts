import { defineFormula, f } from 'formulast';
import {
  AGREEMENT,
  type Ask,
  COUNTS,
  choose,
  DESIGNS,
  GOALS,
  GROUPS,
  OUTCOMES,
  PAIRING,
  PARTNERS,
  PREDICTORS,
  SHAPES,
} from './choose';
import { type Id, TESTS, type Test } from './tests';

const tool = (slug: string) =>
  `stats.${slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())}`;
const get = (id: Id): Test => TESTS[id];
const MISSING = 'Not in the catalog';
const CATS = ['binary', 'category'];

export default defineFormula({
  title: 'Statistical test chooser',
  summary:
    'Asks about your question and data and names a fitting statistical test and where to run it.',
  about:
    'Answer a few questions about what you want to learn and what kind of data you have. The advice follows the selection guides from UCLA and GraphPad. It covers one outcome at a time and assumes subjects are independent of one another unless you say groups are paired. Where the guides differ, Welch’s t-test is preferred to the pooled test, Fisher’s exact test is kept for small counts, and unsure data with 25 or more values per group get a parametric test. Many data sets allow more than one sound analysis, so alternatives are listed too. Tests the catalog doesn’t offer are marked as missing. Clustered samples, surveys with weights, and high-stakes studies call for a statistician.',
  tags: [
    'which statistical test',
    'what test should i use',
    'test selection',
    'choosing a test',
    'hypothesis test',
    'parametric or nonparametric',
    't-test or anova',
    'chi-square or fisher',
    'statistics help',
  ],
  sources: [
    {
      title: 'UCLA OARC: Choosing the Correct Statistical Test in SAS, Stata, SPSS and R',
      url: 'https://stats.oarc.ucla.edu/other/mult-pkg/whatstat/',
    },
    {
      title: 'GraphPad: Choosing a statistical test (FAQ 1790)',
      url: 'https://www.graphpad.com/support/faqid/1790/',
    },
  ],
  steps: [
    { title: 'Question', inputs: ['goal', 'outcome', 'agreement'] },
    {
      title: 'Design',
      help: 'Describe how the data were collected.',
      inputs: ['groups', 'design', 'pairing', 'partner', 'predictors'],
    },
    { title: 'Data', inputs: ['shape', 'counts', 'manyTests'] },
  ],
  inputs: {
    goal: f.choice({ label: 'What do you want to do?', options: GOALS }),
    outcome: f.choice({
      label: 'What kind of outcome did you measure?',
      options: OUTCOMES,
      when: { goal: { not: 'agree' } },
    }),
    agreement: f.choice({
      label: 'What should agree?',
      options: AGREEMENT,
      when: { goal: 'agree' },
    }),
    groups: f.choice({
      label: 'What are you comparing?',
      options: GROUPS,
      when: { goal: 'compare' },
    }),
    design: f.choice({
      label: 'What is the study for?',
      options: DESIGNS,
      when: { goal: 'plan' },
    }),
    pairing: f.choice({
      label: 'Who is in each group?',
      help: 'Before-and-after measurements on the same people are paired.',
      options: PAIRING,
      default: 'independent',
      when: [
        { goal: 'compare', groups: ['two', 'many'] },
        { goal: 'plan', design: ['two', 'many'] },
      ],
    }),
    partner: f.choice({
      label: 'Associated with what?',
      options: PARTNERS,
      default: 'numeric',
      when: { goal: 'relate' },
    }),
    predictors: f.choice({
      label: 'What are the predictors?',
      options: PREDICTORS,
      default: 'several',
      when: { goal: 'predict' },
    }),
    shape: f.choice({
      label: 'How are the measurements spread?',
      help: 'Judge within groups, or for the differences when paired. Earlier data on the same measure counts too.',
      options: SHAPES,
      default: 'normal',
      when: [
        { goal: ['compare', 'relate', 'predict', 'describe'], outcome: 'numeric' },
        { goal: 'relate', outcome: CATS, partner: ['numeric', 'several'] },
      ],
    }),
    counts: f.choice({
      label: 'How large are the counts?',
      options: COUNTS,
      default: 'ample',
      when: [
        { goal: 'compare', outcome: CATS, groups: 'one' },
        { goal: 'compare', outcome: CATS, pairing: 'independent' },
        { goal: 'relate', outcome: CATS, partner: CATS },
      ],
    }),
    manyTests: f.boolean({
      label: 'I will run many tests',
      help: 'For example, one test per metric or per subgroup.',
      default: false,
      when: { goal: ['compare', 'relate', 'predict'] },
    }),
  },
  outputs: {
    test: f.text({ label: 'Recommended test' }),
    availability: f.text({ label: 'Catalog' }),
    slug: f.optional(f.text({ label: 'Catalog slug' })),
    tool: f.optional(f.text({ label: 'Tool name' })),
    available: f.hidden(f.boolean({ label: 'Available in the catalog' })),
    why: f.text({ label: 'Why this test' }),
    assumes: f.text({ label: 'Assumptions' }),
    setup: f.optional(f.text({ label: 'How to set it up' })),
    related: f.table({
      label: 'Related tests',
      max: 10,
      columns: {
        role: f.text({ label: 'Role' }),
        name: f.text({ label: 'Test' }),
        slug: f.optional(f.text({ label: 'Catalog slug' })),
        tool: f.optional(f.text({ label: 'Tool name' })),
      },
    }),
    relatedSetup: f.list({
      label: 'How to set up related tests',
      max: 10,
      of: f.text({ label: 'Setup' }),
    }),
  },
  compute: (i) => {
    const a = i as Ask;
    const pick = choose(a);
    const t = get(pick.id);
    const more = [...pick.more];
    if (i.manyTests && !more.some(([, id]) => id === 'correct'))
      more.push(['Follow-up', 'correct']);

    const near = more.find(
      ([role, id]) =>
        get(id).slug && ['Alternative', 'Plot first', 'Describe instead'].includes(role),
    );
    const fallback = near && get(near[1]);
    return {
      test: t.name,
      availability: t.slug
        ? 'Available'
        : `${MISSING}. Run it in a statistics package.${fallback ? ` In the catalog, see ${fallback.name} (${fallback.slug}).` : ''}`,
      slug: t.slug,
      tool: t.slug && tool(t.slug),
      available: t.slug !== null,
      why: pick.why,
      assumes: t.assumes,
      setup: t.setup ?? null,
      related: more.map(([role, id]) => {
        const r = get(id);
        return {
          role,
          name: r.slug ? r.name : `${r.name} (not in catalog)`,
          slug: r.slug,
          tool: r.slug && tool(r.slug),
        };
      }),
      relatedSetup: more.flatMap(([, id]) => {
        const r = get(id);
        return r.setup ? [`${r.name}: ${r.setup}`] : [];
      }),
    };
  },
  checks: {
    'Slug and tool go together': (o) =>
      o.available === (o.slug !== null) && o.available === (o.tool !== null),
    'Related tests are distinct': (o) =>
      new Set([o.test, ...o.related.map((r) => r.name)]).size === o.related.length + 1,
  },
  examples: [
    {
      title: 'Two separate groups',
      inputs: { goal: 'compare', outcome: 'numeric', groups: 'two' },
      outputs: {
        test: 'Welch’s t-test',
        slug: 'two-sample-t-test',
        tool: 'stats.twoSampleTTest',
        available: true,
      },
    },
    {
      title: 'Before and after, skewed',
      inputs: {
        goal: 'compare',
        outcome: 'numeric',
        groups: 'two',
        pairing: 'paired',
        shape: 'skewed',
      },
      outputs: { test: 'Wilcoxon signed-rank test', tool: 'stats.wilcoxonSignedRankTest' },
    },
    {
      title: 'Four store layouts',
      inputs: { goal: 'compare', outcome: 'numeric', groups: 'many', shape: 'unsureLarge' },
      outputs: { test: 'One-way ANOVA', slug: 'one-way-anova' },
    },
    {
      title: 'Small pilot with a yes-or-no result',
      inputs: { goal: 'compare', outcome: 'binary', groups: 'two', counts: 'sparse' },
      outputs: { test: 'Fisher’s exact test', slug: 'fisher-exact-test' },
    },
    {
      title: 'How long machines last',
      inputs: { goal: 'describe', outcome: 'survival' },
      outputs: { test: 'Kaplan–Meier curve', slug: 'survival-curve' },
    },
    {
      title: 'Ratings against waiting time',
      inputs: { goal: 'relate', outcome: 'ordinal', partner: 'numeric', manyTests: true },
      outputs: { test: 'Spearman rank correlation', slug: 'correlation' },
    },
    {
      title: 'Region and product choice',
      inputs: { goal: 'relate', outcome: 'category', partner: 'category' },
      outputs: { test: 'Chi-square test with Cramér’s V', tool: 'stats.chiSquareTest' },
    },
    {
      title: 'Predicting churn from several columns',
      inputs: { goal: 'predict', outcome: 'binary', predictors: 'several' },
      outputs: { test: 'Multiple logistic regression', available: false, slug: null, tool: null },
    },
    {
      title: 'Two reviewers labeling tickets',
      inputs: { goal: 'agree', agreement: 'twoLabels' },
      outputs: { test: 'Cohen’s kappa', slug: 'inter-rater-agreement' },
    },
    {
      title: 'Sizing a conversion test',
      inputs: { goal: 'plan', outcome: 'binary', design: 'two' },
      outputs: { test: 'Sample size for comparing two proportions', tool: 'stats.sampleSize' },
    },
  ],
});

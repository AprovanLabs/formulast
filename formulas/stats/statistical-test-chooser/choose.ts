import type { Id } from './tests';

export const GOALS = {
  compare: 'Compare groups or a reference value',
  relate: 'Measure an association',
  predict: 'Predict or explain an outcome',
  describe: 'Describe one group',
  agree: 'Measure agreement or reliability',
  plan: 'Plan a sample size',
};
export const OUTCOMES = {
  numeric: 'Measurement (time, price, weight)',
  ordinal: 'Rating or rank (1–5 stars)',
  binary: 'Yes or no (bought, passed)',
  category: 'Three or more categories',
  survival: 'Time until an event, some censored',
};
export const GROUPS = {
  one: 'One group against a fixed value',
  two: 'Two groups',
  many: 'Three or more groups',
};
export const DESIGNS = {
  estimate: 'Estimate one value',
  one: 'Compare one group with a fixed value',
  two: 'Compare two groups',
  many: 'Compare three or more groups',
};
export const PAIRING = {
  independent: 'Separate subjects in each group',
  paired: 'Same or matched subjects',
};
export const SHAPES = {
  normal: 'Roughly bell-shaped',
  skewed: 'Skewed or with outliers',
  unsureLarge: 'Not sure, 25 or more per group',
  unsureSmall: 'Not sure, fewer than 25 per group',
};
export const COUNTS = {
  ample: 'About 5 or more expected in each cell',
  sparse: 'Fewer than 5 expected in some cells',
};
export const PARTNERS = {
  numeric: 'One measurement',
  ordinal: 'One rating or rank',
  binary: 'One yes-or-no variable',
  category: 'One variable with 3+ categories',
  several: 'Several measurements, all pairs',
};
export const PREDICTORS = {
  one: 'One measurement',
  several: 'Several measurements',
  factors: 'Two or more grouping factors',
  mixed: 'A mix of groups and measurements',
};
export const AGREEMENT = {
  twoLabels: 'Two raters, unordered labels',
  twoOrdered: 'Two raters, ordered ratings',
  manyLabels: 'Three or more raters, labels',
  manyOrdered: 'Three or more raters, ratings or ranks',
  measures: 'Raters or instruments, measurements',
  items: 'Questionnaire items on one scale',
};

export interface Ask {
  goal: keyof typeof GOALS;
  outcome: keyof typeof OUTCOMES;
  groups: keyof typeof GROUPS;
  design: keyof typeof DESIGNS;
  pairing: keyof typeof PAIRING;
  shape: keyof typeof SHAPES;
  counts: keyof typeof COUNTS;
  partner: keyof typeof PARTNERS;
  predictors: keyof typeof PREDICTORS;
  agreement: keyof typeof AGREEMENT;
}

export interface Pick {
  id: Id;
  why: string;
  /** [role, test] */
  more: [string, Id][];
}

const ALT = 'Alternative';
const NEXT = 'Follow-up';
const FIRST = 'Check first';
const SIZE = 'Effect size';
const P = (id: Id, why: string, ...more: [string, Id][]): Pick => ({ id, why, more });

const isParam = (a: Ask) =>
  a.outcome === 'numeric' && (a.shape === 'normal' || a.shape === 'unsureLarge');
const isCat = (o: string) => o === 'binary' || o === 'category';
const unsure = (a: Ask): [string, Id][] =>
  a.shape.startsWith('unsure') ? [[FIRST, 'normality']] : [];
const rankWhy = (a: Ask) =>
  a.outcome === 'ordinal'
    ? 'Ratings have an order but uneven steps, so a rank-based test fits.'
    : 'A rank-based test doesn’t need bell-shaped data.';

function table(a: Ask, square: boolean): Pick {
  const extra: [string, Id][] = square ? [[SIZE, 'odds']] : [];
  if (a.counts === 'sparse')
    return square
      ? P(
          'fisher',
          'With small counts in a 2×2 table, an exact test is safer than the chi-square approximation.',
          [ALT, 'chi'],
          ...extra,
        )
      : P(
          'ffh',
          'Small expected counts make the chi-square approximation unreliable. Merging sparse categories is another way out.',
          [ALT, 'chi'],
        );
  return P(
    'chi',
    'It compares counts across independent groups when expected counts are large enough.',
    ...(square
      ? ([
          [ALT, 'fisher'],
          [ALT, 'twoZ'],
        ] as [string, Id][])
      : []),
    ...extra,
  );
}

function compare(a: Ask): Pick {
  const { outcome: o, groups: g } = a;
  const paired = g !== 'one' && a.pairing === 'paired';
  const check: [string, Id][] =
    o !== 'numeric' ? [] : unsure(a).map(([role, id]) => [role, paired ? 'normalityPaired' : id]);
  if (o === 'numeric' || o === 'ordinal') {
    const param = isParam(a);
    const r = rankWhy(a);
    if (g === 'one')
      return param
        ? P(
            'oneT',
            'It tests whether the mean of one group differs from a fixed value.',
            ...check,
            [ALT, 'signRank1'],
          )
        : P(
            'signRank1',
            `${r} It tests whether values center on a fixed value.`,
            ...check,
            [ALT, 'sign'],
            ...(o === 'numeric' ? ([[ALT, 'oneT']] as [string, Id][]) : []),
          );
    if (g === 'two' && !paired)
      return param
        ? P(
            'welch',
            'It compares the means of two separate groups and stays reliable when their spreads differ.',
            ...check,
            [ALT, 'student'],
            [ALT, 'mw'],
          )
        : P(
            'mw',
            `${r} It compares two separate groups.`,
            ...check,
            ...(o === 'numeric' ? ([[ALT, 'welch']] as [string, Id][]) : []),
          );
    if (g === 'two')
      return param
        ? P(
            'pairedT',
            'It tests the average difference within each pair, which removes differences between subjects.',
            ...check,
            [ALT, 'signRank'],
          )
        : P(
            'signRank',
            `${r} It works on the difference within each pair.`,
            ...check,
            [ALT, 'signPaired'],
            ...(o === 'numeric' ? ([[ALT, 'pairedT']] as [string, Id][]) : []),
          );
    if (!paired)
      return param
        ? P(
            'anova',
            'It tests whether any of several group means differ in a single test.',
            [FIRST, 'levene'],
            ...check,
            [NEXT, 'tukey'],
            [ALT, 'welchAnova'],
            [ALT, 'kw'],
          )
        : P(
            'kw',
            `${r} It tests whether any of several separate groups differs.`,
            ...check,
            [NEXT, 'dunn'],
            ...(o === 'numeric' ? ([[ALT, 'anova']] as [string, Id][]) : []),
          );
    return param
      ? P(
          'rmAnova',
          'It compares three or more means measured on the same subjects.',
          ...check,
          [ALT, 'mixed'],
          [ALT, 'friedman'],
        )
      : P(
          'friedman',
          `${r} It ranks conditions within each subject.`,
          ...check,
          ...(o === 'numeric' ? ([[ALT, 'rmAnova']] as [string, Id][]) : []),
        );
  }
  if (o === 'survival') {
    if (g === 'one')
      return P(
        'oneLogRank',
        'Comparing one censored sample with a reference needs a known survival curve.',
        ['Describe instead', 'km'],
      );
    if (paired)
      return P(
        'stratCox',
        'Matched survival times need a model that compares within each matched set.',
        [ALT, 'km'],
      );
    return P(
      'logRank',
      'It compares survival curves of separate groups while allowing for censoring.',
      ['Plot first', 'km'],
      [ALT, 'cox'],
    );
  }
  if (g === 'one') {
    if (o === 'binary')
      return a.counts === 'sparse'
        ? P('binom', 'An exact test of one proportion is valid however small the counts.')
        : P(
            'binom',
            'It tests one proportion against a fixed value and is valid at any size.',
            [ALT, 'oneZ'],
            [ALT, 'gof'],
          );
    return a.counts === 'sparse'
      ? P(
          'multinomialExact',
          'An exact test suits category counts too small for the chi-square approximation.',
          [ALT, 'gof'],
        )
      : P('gof', 'It tests whether counts across categories match expected shares.');
  }
  if (!paired) return table(a, g === 'two' && o === 'binary');
  if (o === 'binary')
    return g === 'two'
      ? P('mcnemar', 'It tests whether a yes-or-no outcome shifted within the same subjects.', [
          ALT,
          'condLogit',
        ])
      : P(
          'cochranQ',
          'It extends McNemar’s test to three or more conditions on the same subjects.',
          [ALT, 'gee'],
        );
  return g === 'two'
    ? P('bowker', 'It extends McNemar’s test to outcomes with more than two categories.')
    : P(
        'geeMulti',
        'A model for repeated categorical outcomes handles several conditions on the same subjects.',
      );
}

function relate(a: Ask): Pick {
  const { outcome: o, partner: q } = a;
  if (o === 'survival')
    return isCat(q)
      ? P(
          'logRank',
          'For time-to-event data, association with a category is a comparison of survival curves.',
          ['Plot first', 'km'],
          [ALT, 'cox'],
        )
      : P(
          'cox',
          'It measures how a predictor relates to the rate of an event while allowing for censoring.',
        );
  if (isCat(o) && isCat(q)) {
    const t = table(a, o === 'binary' && q === 'binary');
    return t.id === 'chi'
      ? {
          ...t,
          id: 'cramer',
          why: 'The test asks whether two categorical variables are linked and Cramér’s V says how strongly.',
        }
      : t;
  }
  if (isCat(o) || isCat(q)) {
    const num = isCat(o) ? q : o;
    const cat = isCat(o) ? o : q;
    const t = compare({
      ...a,
      outcome: num === 'several' ? 'numeric' : (num as Ask['outcome']),
      groups: cat === 'binary' ? 'two' : 'many',
      pairing: 'independent',
    });
    if (num === 'several')
      return {
        ...t,
        why: `A link between a category and measurements is a comparison of groups. ${t.why} Run it once per measurement and correct for the number of tests.`,
        more: [...t.more, [NEXT, 'correct']],
      };
    return {
      ...t,
      why: `A link between a category and a ${num === 'ordinal' ? 'rating' : 'measurement'} is a comparison of groups. ${t.why}`,
    };
  }
  const check = o === 'numeric' ? unsure(a) : [];
  if (q === 'several')
    return isParam(a)
      ? P(
          'matrix',
          'It shows the correlation of every pair of variables at once.',
          ...check,
          [NEXT, 'correct'],
          [ALT, 'pearson'],
        )
      : P(
          'rankMatrix',
          `${rankWhy(a).replace('test', 'correlation')} It shows the correlation of every pair of variables at once.`,
          ...check,
          [NEXT, 'correct'],
          [ALT, 'kendall'],
          [ALT, 'spearman'],
        );
  if (isParam(a) && q === 'numeric')
    return P(
      'pearson',
      'It measures how closely two measurements follow a straight line.',
      ...check,
      [ALT, 'spearman'],
      [ALT, 'linear'],
    );
  return P(
    'spearman',
    'Working on ranks suits ratings, skewed values, and curved but steady relations.',
    ...check,
    [ALT, 'kendall'],
    ...(o === 'numeric' && q === 'numeric' ? ([[ALT, 'pearson']] as [string, Id][]) : []),
  );
}

function predict(a: Ask): Pick {
  const { outcome: o, predictors: q } = a;
  if (o === 'survival')
    return P(
      'cox',
      'It estimates how each predictor changes the rate of an event, allowing for censoring.',
    );
  if (o === 'ordinal')
    return P(
      'ordinal',
      'It models an ordered outcome without assuming equal steps between levels.',
      ...(q === 'one' ? ([[ALT, 'spearman']] as [string, Id][]) : []),
    );
  if (o === 'category')
    return P(
      'multinom',
      'It models the odds of each category against a reference category.',
      ...(q === 'factors' ? [] : ([[ALT, 'lda']] as [string, Id][])),
    );
  if (o === 'binary')
    return q === 'one'
      ? P('logit', 'It models how the odds of a yes-or-no outcome change with one predictor.')
      : q === 'factors'
        ? P(
            'flogit',
            'It estimates the separate and combined effects of several factors on a yes-or-no outcome.',
          )
        : P(
            'mlogit',
            'It estimates each predictor’s effect on the odds of a yes-or-no outcome, holding the others fixed.',
          );
  const rough: [string, Id][] = isParam(a)
    ? []
    : [
        [ALT, 'hc3'],
        [ALT, 'robust'],
      ];
  const check = unsure(a);
  const tail = isParam(a)
    ? ''
    : ' Check the residuals, and consider transforming a skewed outcome.';
  if (q === 'one')
    return P(
      'linear',
      `It fits a line that predicts the outcome from one predictor.${tail}`,
      ...check,
      [ALT, isParam(a) ? 'pearson' : 'spearman'],
      ...rough,
    );
  if (q === 'several')
    return P(
      'multiple',
      `It estimates each predictor’s effect while holding the others fixed.${tail}`,
      [FIRST, isParam(a) ? 'matrix' : 'rankMatrix'],
      ...check,
      ...rough,
    );
  if (q === 'factors')
    return P(
      'twoWay',
      `It tests each factor’s effect and whether the factors interact.${tail} The tool takes two factors; for three or more, multiple regression estimates their additive effects.`,
      ...check,
      [ALT, 'additive'],
    );
  return P(
    'ancova',
    `It estimates the effect of each group and measurement while holding the others fixed. Comparing groups adjusted for a measurement this way is also called ANCOVA.${tail}`,
    ...check,
    ...rough,
  );
}

function describe(a: Ask): Pick {
  switch (a.outcome) {
    case 'numeric':
      return isParam(a)
        ? P(
            'describe',
            'The mean and standard deviation summarize roughly symmetric data.',
            ...unsure(a),
            [NEXT, 'meanCi'],
            [FIRST, 'outliers'],
          )
        : P('median', 'The median and quartiles resist skew and outliers.', ...unsure(a), [
            NEXT,
            'medianCi',
          ]);
    case 'ordinal':
      return P('median', 'The median and quartiles summarize ordered ratings.', [NEXT, 'medianCi']);
    case 'binary':
      return P('propCi', 'A proportion with an interval shows both the rate and its uncertainty.');
    case 'category':
      return P(
        'multiCi',
        'Widening each category’s interval keeps the chance that all of them hold at the chosen level.',
      );
    default:
      return P(
        'km',
        'It estimates the share still free of the event over time, including censored subjects.',
      );
  }
}

function agree(a: Ask): Pick {
  switch (a.agreement) {
    case 'twoLabels':
      return P('cohen', 'It measures agreement between two raters beyond what chance would give.', [
        ALT,
        'kripp',
      ]);
    case 'twoOrdered':
      return P(
        'wkappa',
        'Weights give partial credit when two raters are only one step apart.',
        [ALT, 'icc'],
        [ALT, 'kripp'],
      );
    case 'manyLabels':
      return P('fleiss', 'It measures agreement beyond chance among several raters.', [
        ALT,
        'kripp',
      ]);
    case 'manyOrdered':
      return P(
        'kendallW',
        'It measures how consistently several raters order the same subjects.',
        [ALT, 'kripp'],
        [ALT, 'icc'],
      );
    case 'measures':
      return P(
        'icc',
        'It measures how consistently raters or instruments measure the same subjects.',
        [ALT, 'bland'],
      );
    default:
      return P('alpha', 'It measures how consistently the items of one scale move together.', [
        ALT,
        'omega',
      ]);
  }
}

function plan(a: Ask): Pick {
  const { outcome: o, design: d } = a;
  const paired = (d === 'two' || d === 'many') && a.pairing === 'paired';
  if (o === 'survival')
    return d === 'estimate'
      ? P(
          'powerPaired',
          'Simulating follow-up and censoring shows how precisely a survival curve can be estimated.',
        )
      : P('powerSurv', 'Survival studies are sized by the number of events needed.');
  if (d === 'estimate') {
    if (o === 'numeric')
      return P('sizeMean', 'It finds the sample that pins down a mean within a chosen margin.');
    return P(
      'sizeProp',
      o === 'binary'
        ? 'It finds the sample that pins down a proportion within a chosen margin.'
        : 'Sizing for the key category’s share, or for 50% to be safe, is the usual approach.',
    );
  }
  if (o === 'numeric' || o === 'ordinal') {
    const rank: [string, Id][] = o === 'ordinal' ? [[ALT, 'powerRank']] : [];
    const tail =
      o === 'ordinal' ? ' For ratings, add roughly 15% as an allowance for a rank test.' : '';
    if (d === 'many')
      return paired
        ? P('powerRm', 'Several measurements per subject need a design-specific calculation.')
        : P('powerAnova', 'It sizes a comparison of three or more means.', [ALT, 'planMeanMany']);
    return P(
      d === 'one' ? 'powerSingle' : paired ? 'powerPairs' : 'power',
      `It finds the sample needed to detect a chosen difference in means.${tail}`,
      ...rank,
      ...(d === 'two' && !paired ? ([[ALT, 'planMean']] as [string, Id][]) : []),
    );
  }
  if (paired && (o === 'category' || d === 'many'))
    return P(
      'powerPaired',
      'Simulating this repeated categorical design is the most dependable way to size it.',
    );
  if (paired)
    return P(
      'powerMc',
      'Paired yes-or-no designs are sized from the share of pairs expected to disagree.',
    );
  if (o === 'binary' && d === 'two')
    return P('sizeTwo', 'It finds the size of each group needed to detect a change in a rate.', [
      ALT,
      'plan',
    ]);
  if (o === 'binary' && d === 'one')
    return P('powerOne', 'It finds the sample needed to tell one proportion from a fixed value.', [
      ALT,
      'powerChi',
    ]);
  return P(
    'powerChi',
    'It sizes a chi-square test from an assumed effect size.',
    ...(o === 'binary' && d === 'many' ? ([[ALT, 'planMany']] as [string, Id][]) : []),
  );
}

export function choose(a: Ask): Pick {
  switch (a.goal) {
    case 'compare':
      return compare(a);
    case 'relate':
      return relate(a);
    case 'predict':
      return predict(a);
    case 'describe':
      return describe(a);
    case 'agree':
      return agree(a);
    default:
      return plan(a);
  }
}

export interface Test {
  name: string;
  slug: string | null;
  assumes: string;
  setup?: string;
}

const T = (name: string, slug: string | null, assumes: string, setup?: string): Test => ({
  name,
  slug,
  assumes,
  setup,
});

const NORMAL = 'Independent observations and roughly normal values, or a large sample.';
const COUNTS =
  'Independent observations, each counted once, and expected counts of about 5 or more.';
const LOGIT =
  'Independent observations, a straight-line relation on the log-odds scale, and roughly 10 or more events per predictor.';
const HAZARD =
  'Independent subjects, censoring unrelated to risk, and hazard ratios that stay constant over time.';

export const TESTS = {
  describe: T(
    'Mean and standard deviation',
    'descriptive-statistics',
    'A representative sample. The mean is pulled by outliers.',
  ),
  median: T(
    'Median and interquartile range',
    'descriptive-statistics',
    'A representative sample. Values need only have an order.',
    'Read “Median”, “First quartile”, and “Third quartile”. The interquartile range is the gap between the quartiles.',
  ),
  meanCi: T(
    'Confidence interval for a mean',
    'confidence-interval',
    NORMAL,
    'Choose “Mean, t interval”, the default.',
  ),
  propCi: T(
    'Proportion with a confidence interval',
    'confidence-interval',
    'Independent trials with the same chance of success.',
    'Choose “Proportion, Wilson score”.',
  ),
  medianCi: T(
    'Confidence interval for a median',
    null,
    'Independent observations with a natural order.',
  ),
  multiCi: T(
    'Bonferroni-adjusted intervals for each proportion',
    'confidence-interval',
    'Independent observations, each in one category. The adjustment is conservative.',
    'Choose “Proportion, Wilson score” and run it once per category, with that category’s count as “Number of successes”. For k categories at 95% overall, set “Confidence level” to 100 − 5/k percent, such as 99% for five.',
  ),
  km: T(
    'Kaplan–Meier curve',
    'survival-curve',
    'Independent subjects and censoring unrelated to the risk of the event.',
    'Enter columns in this order: time, then event (1 if it happened, 0 if censored).',
  ),
  oneT: T('One-sample t-test', 'one-sample-t-test', NORMAL),
  welch: T(
    'Welch’s t-test',
    'two-sample-t-test',
    'Two independent groups and roughly normal values, or large samples. Spreads may differ.',
    'Leave “Assume equal variances (pooled test)” off, which is the default.',
  ),
  student: T(
    'Student’s pooled t-test',
    'two-sample-t-test',
    'Two independent groups, roughly normal values, and equal spreads.',
    'Turn on “Assume equal variances (pooled test)”.',
  ),
  pairedT: T(
    'Paired t-test',
    'paired-t-test',
    'Independent pairs whose differences are roughly normal.',
  ),
  anova: T(
    'One-way ANOVA',
    'one-way-anova',
    'Independent groups, roughly normal values in each, and similar spreads.',
  ),
  welchAnova: T(
    'Welch’s ANOVA',
    null,
    'Independent groups and roughly normal values. Spreads may differ.',
  ),
  tukey: T('Tukey’s HSD test', 'tukey-hsd', 'The same assumptions as one-way ANOVA.'),
  rmAnova: T(
    'Repeated-measures ANOVA',
    null,
    'Every subject measured under every condition, roughly normal residuals, and similar variances of the differences (sphericity).',
  ),
  mixed: T(
    'Linear mixed-effects model',
    null,
    'Roughly normal residuals and a suitable structure for the correlation within subjects.',
  ),
  signRank1: T(
    'One-sample Wilcoxon signed-rank test',
    'wilcoxon-signed-rank-test',
    'Independent observations spread roughly symmetrically around their center.',
    'Enter each value under “After” and the reference value under “Before”.',
  ),
  sign: T(
    'Sign test',
    'one-proportion-test',
    'Independent observations with a natural order.',
    'Drop values equal to the reference. Enter the number above it as “Successes” and all remaining values as “Trials”, set “Hypothesized proportion” to 50%, and choose “Exact binomial”.',
  ),
  signPaired: T(
    'Sign test',
    'one-proportion-test',
    'Independent pairs whose differences have a direction.',
    'Drop tied pairs. Enter the number of pairs that rose as “Successes” and all changed pairs as “Trials”, set “Hypothesized proportion” to 50%, and choose “Exact binomial”.',
  ),
  mw: T(
    'Mann–Whitney U test',
    'mann-whitney-test',
    'Two independent groups. Read it as a difference in medians only when the groups have similar shapes.',
  ),
  signRank: T(
    'Wilcoxon signed-rank test',
    'wilcoxon-signed-rank-test',
    'Independent pairs whose differences are roughly symmetric.',
  ),
  kw: T(
    'Kruskal–Wallis test',
    'kruskal-wallis-test',
    'Independent groups and values with a natural order.',
  ),
  dunn: T(
    'Dunn’s test',
    'kruskal-wallis-test',
    'Follows a Kruskal–Wallis test on the same groups.',
    'Read “Adjusted p” in the “Dunn’s pairwise comparisons” table.',
  ),
  friedman: T(
    'Friedman test',
    'friedman-test',
    'Every subject measured under every condition, and independent subjects.',
  ),
  levene: T(
    'Levene’s test',
    'variance-equality-test',
    'Independent groups.',
    'Leave “Test” on “Levene, centered on median”, the default.',
  ),
  normality: T(
    'Check of skewness and normality',
    'skewness-and-kurtosis',
    'At least 8 values. A large p-value doesn’t prove normality.',
    'Read “Normality check”. With several groups or variables, check each on its own.',
  ),
  normalityPaired: T(
    'Check of skewness and normality',
    'skewness-and-kurtosis',
    'At least 8 pairs. A large p-value doesn’t prove normality.',
    'Enter the difference within each pair, or between each pair of conditions, and read “Normality check”.',
  ),
  outliers: T(
    'Outlier detection',
    'outlier-detection',
    'Remove a value only for a reason found outside the data.',
  ),
  binom: T(
    'Exact binomial test',
    'one-proportion-test',
    'Independent trials with the same chance of success.',
    'Set “Test” to “Exact binomial”.',
  ),
  oneZ: T(
    'One-proportion z-test',
    'one-proportion-test',
    'Independent trials and about 10 or more expected successes and failures.',
    'Set “Test” to “z test”.',
  ),
  gof: T(
    'Chi-square goodness-of-fit test',
    'chi-square-test',
    COUNTS,
    'Enter a single row of counts. Add “Expected weights” unless equal shares are expected.',
  ),
  multinomialExact: T(
    'Exact multinomial test',
    null,
    'Independent observations, each in one category.',
  ),
  chi: T(
    'Chi-square test of independence',
    'chi-square-test',
    COUNTS,
    'Enter one row of counts per group.',
  ),
  cramer: T(
    'Chi-square test with Cramér’s V',
    'chi-square-test',
    COUNTS,
    'Enter the counts as a table and read “Cramér’s V” for the strength of the association.',
  ),
  fisher: T(
    'Fisher’s exact test',
    'fisher-exact-test',
    'Independent observations in a 2×2 table, each counted once.',
  ),
  ffh: T('Fisher–Freeman–Halton exact test', null, 'Independent observations, each counted once.'),
  twoZ: T(
    'Two-proportion z-test',
    'ab-test-significance',
    'Two independent groups with enough successes and failures in each.',
  ),
  odds: T(
    'Odds ratio and relative risk',
    'odds-ratio',
    'Two independent groups. Relative risk needs risks measured directly.',
  ),
  mcnemar: T('McNemar’s test', 'mcnemar-test', 'Independent pairs and a yes-or-no outcome.'),
  bowker: T(
    'McNemar–Bowker test',
    null,
    'Independent pairs and the same categories at both times.',
  ),
  cochranQ: T(
    'Cochran’s Q test',
    null,
    'Every subject measured under every condition with a yes-or-no outcome.',
  ),
  gee: T(
    'Repeated-measures logistic regression',
    null,
    'A suitable structure for the correlation within subjects.',
  ),
  condLogit: T('Conditional logistic regression', null, 'Independent matched sets.'),
  oneLogRank: T(
    'One-sample log-rank test',
    null,
    'A known reference survival curve and censoring unrelated to risk.',
  ),
  logRank: T(
    'Log-rank test',
    'survival-curve',
    HAZARD,
    'Enter columns in this order: time, event, group. Then and read “Log-rank p-value”.',
  ),
  cox: T('Cox proportional hazards regression', null, HAZARD),
  stratCox: T(
    'Stratified Cox regression',
    null,
    'Independent matched sets and hazard ratios that stay constant over time.',
  ),
  pearson: T(
    'Pearson correlation',
    'correlation',
    'Independent pairs, a straight-line relation, and no extreme outliers.',
    'Read “Pearson’s r” and “p-value for r”.',
  ),
  spearman: T(
    'Spearman rank correlation',
    'correlation',
    'Independent pairs and a relation that steadily rises or falls.',
    'Read “Spearman’s ρ” and “p-value for ρ”.',
  ),
  kendall: T(
    'Kendall’s tau',
    'correlation-matrix',
    'Independent pairs. Handles many ties well.',
    'Enter the two variables as columns and set “Method” to “Kendall (ranks, small samples)”.',
  ),
  matrix: T(
    'Correlation matrix',
    'correlation-matrix',
    'Independent rows. With many pairs, some look strong by chance.',
    'Leave “Method” on “Pearson (linear)”. P-values are adjusted for many tests by default.',
  ),
  rankMatrix: T(
    'Spearman correlation matrix',
    'correlation-matrix',
    'Independent rows and relations that steadily rise or fall.',
    'Set “Method” to “Spearman (ranks)”. P-values are adjusted for many tests by default.',
  ),
  linear: T(
    'Simple linear regression',
    'linear-regression',
    'A straight-line relation and independent, roughly normal residuals with constant spread.',
    'Enter the predictor as x and the outcome as y.',
  ),
  multiple: T(
    'Multiple linear regression',
    'multiple-regression',
    'Independent, roughly normal residuals with constant spread, and predictors that aren’t near copies of one another.',
    'Name the “Outcome column”, or put it first.',
  ),
  twoWay: T(
    'Two-way ANOVA',
    'two-way-anova',
    'Independent observations, roughly normal residuals, similar spreads, and data for every combination of factors.',
  ),
  ancova: T(
    'Multiple regression with group indicators (ANCOVA)',
    'multiple-regression',
    'The assumptions of linear regression, plus the same slope in every group.',
    'Name the “Outcome column” and enter each grouping factor as a text column with up to 8 categories. Each becomes 0/1 indicators.',
  ),
  additive: T(
    'Multiple regression with group indicators',
    'multiple-regression',
    'Independent observations and the assumptions of linear regression. It estimates additive effects, without interactions.',
    'Name the “Outcome column” and enter each factor as a text column with up to 8 categories.',
  ),
  hc3: T(
    'Regression with robust standard errors',
    'multiple-regression',
    'Independent observations. Allows uneven spread, though outliers can still pull the fit.',
    'Under “More options”, set “Standard errors” to “Robust (HC3)”.',
  ),
  robust: T(
    'Robust or quantile regression',
    null,
    'Independent observations. Fewer demands on the shape of the residuals.',
  ),
  ordinal: T(
    'Ordinal logistic regression',
    null,
    'Independent observations and the same effect of each predictor at every cut point.',
  ),
  logit: T('Simple logistic regression', null, LOGIT),
  mlogit: T('Multiple logistic regression', null, LOGIT),
  flogit: T('Factorial logistic regression', null, LOGIT),
  multinom: T(
    'Multinomial logistic regression',
    null,
    'Independent observations and categories whose relative odds don’t depend on the other categories.',
  ),
  lda: T(
    'Discriminant analysis',
    null,
    'Roughly normal predictors with the same covariance in every category.',
  ),
  cohen: T(
    'Cohen’s kappa',
    'inter-rater-agreement',
    'Two raters judging the same subjects independently.',
    'Leave “Method” on “Cohen’s kappa (two raters)”, the default.',
  ),
  wkappa: T(
    'Weighted kappa',
    'inter-rater-agreement',
    'Two raters and categories with a natural order.',
    'Choose “Cohen’s kappa (two raters)” and set “Weighting” to “Linear” or “Quadratic”.',
  ),
  fleiss: T(
    'Fleiss’ kappa',
    'inter-rater-agreement',
    'The same number of ratings for every subject.',
    'Set “Method” to “Fleiss’ kappa (several raters)”.',
  ),
  kripp: T('Krippendorff’s alpha', null, 'Works with missing ratings and any kind of scale.'),
  kendallW: T(
    'Kendall’s W',
    'friedman-test',
    'Every rater scores every subject.',
    'Put one rater on each row and one subject in each column, then read “Kendall’s W”.',
  ),
  icc: T(
    'Intraclass correlation',
    null,
    'Raters and subjects chosen to match the form of the coefficient you pick.',
  ),
  bland: T(
    'Bland–Altman analysis',
    null,
    'Two methods and differences with a steady spread across the range.',
  ),
  alpha: T(
    'Cronbach’s alpha',
    'cronbach-alpha',
    'Items that measure one thing, all scored in the same direction.',
    'Put one item per column and list the column numbers of negatively worded items under “Items to reverse”.',
  ),
  omega: T('McDonald’s omega', null, 'A single underlying factor. Items may load on it unequally.'),
  sizeMean: T(
    'Sample size for estimating a mean',
    'sample-size',
    'Simple random sampling and a guess at the standard deviation.',
    'Set “Goal of the study” to “Estimate a mean”.',
  ),
  sizeProp: T(
    'Sample size for estimating a proportion',
    'sample-size',
    'Simple random sampling.',
    'Set “Goal of the study” to “Estimate a proportion”, the default.',
  ),
  sizeTwo: T(
    'Sample size for comparing two proportions',
    'sample-size',
    'Two independent groups of equal size.',
    'Set “Goal of the study” to “Compare two proportions”.',
  ),
  plan: T(
    'A/B experiment plan',
    'experiment-plan',
    'Steady traffic and independent visitors.',
    'Leave “Metric” on “Conversion rate”.',
  ),
  planMany: T(
    'A/B experiment plan',
    'experiment-plan',
    'Steady traffic and independent visitors. Each group is compared with one control.',
    'Set “Variants besides the control” to one less than the number of groups (up to 10).',
  ),
  planMean: T(
    'A/B experiment plan',
    'experiment-plan',
    'Steady traffic and independent visitors.',
    'Set “Metric” to “Average per visitor”.',
  ),
  planMeanMany: T(
    'A/B experiment plan',
    'experiment-plan',
    'Steady traffic and independent visitors. Each group is compared with one control.',
    'Set “Metric” to “Average per visitor” and “Variants besides the control” to one less than the number of groups (up to 10).',
  ),
  power: T(
    'Power analysis for a t-test',
    'power-analysis-means',
    'Roughly normal values and a guess at the difference and its spread.',
    'Leave “Design” on “Two independent groups” and fill in “Difference to detect” and “Power”.',
  ),
  powerSingle: T(
    'Power analysis for a one-sample t-test',
    'power-analysis-means',
    'Roughly normal values and a guess at the difference and its spread.',
    'Set “Design” to “One group” and fill in “Difference to detect” and “Power”.',
  ),
  powerPairs: T(
    'Power analysis for a paired t-test',
    'power-analysis-means',
    'Roughly normal differences within pairs and a guess at their spread.',
    'Set “Design” to “Paired measurements”, give the “Standard deviation of differences”, and fill in “Difference to detect” and “Power”.',
  ),
  powerRank: T('Power analysis for a rank test', null, 'An assumed shape for the distributions.'),
  powerAnova: T(
    'Power analysis for ANOVA',
    null,
    'Independent groups, equal spreads, and an assumed effect size.',
  ),
  powerRm: T(
    'Power analysis for repeated measures',
    null,
    'An assumed effect size and correlation within subjects.',
  ),
  powerChi: T(
    'Power analysis for a chi-square test',
    null,
    'Independent observations and an assumed effect size such as Cohen’s w.',
  ),
  powerMc: T('Power analysis for McNemar’s test', null, 'An assumed share of pairs that disagree.'),
  powerSurv: T(
    'Power analysis for a log-rank test',
    null,
    'An assumed hazard ratio and share of subjects with the event.',
  ),
  geeMulti: T(
    'Multinomial mixed-effects model',
    null,
    'A suitable structure for the correlation within subjects.',
  ),
  powerOne: T(
    'Power analysis for a one-proportion test',
    null,
    'Independent trials and an assumed true proportion.',
  ),
  powerPaired: T(
    'Power analysis by simulation',
    null,
    'A realistic model of the data you expect to collect.',
  ),
  correct: T(
    'Multiple-testing correction',
    'multiple-testing-correction',
    'Include every test you ran, significant or not.',
  ),
} satisfies Record<string, Test>;

export type Id = keyof typeof TESTS;

import { existsSync } from 'node:fs';
import { toolName } from 'formulast/runtime';
import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import {
  AGREEMENT,
  COUNTS,
  DESIGNS,
  GROUPS,
  OUTCOMES,
  PAIRING,
  PARTNERS,
  PREDICTORS,
  SHAPES,
} from './choose';
import formula from './formula';
import { TESTS } from './tests';

const keys = Object.keys;
const all: any[] = [];
for (const agreement of keys(AGREEMENT)) all.push({ goal: 'agree', agreement });
for (const outcome of keys(OUTCOMES)) {
  const each = (base: Record<string, string>) => {
    for (const shape of keys(SHAPES))
      for (const counts of keys(COUNTS)) all.push({ outcome, shape, counts, ...base });
  };
  each({ goal: 'describe' });
  for (const partner of keys(PARTNERS)) each({ goal: 'relate', partner });
  for (const predictors of keys(PREDICTORS)) each({ goal: 'predict', predictors });
  for (const pairing of keys(PAIRING)) {
    for (const groups of keys(GROUPS)) each({ goal: 'compare', groups, pairing });
    for (const design of keys(DESIGNS)) all.push({ goal: 'plan', outcome, design, pairing });
  }
}

describe('statistical test chooser', () => {
  it('answers every combination of answers', () => {
    const seen = new Set<string>();
    for (const a of all) {
      const o = run(formula, { ...a, manyTests: true });
      seen.add(o.test);
      for (const r of o.related) seen.add(r.name.replace(' (not in catalog)', ''));
      if (o.slug) expect(o.tool).toBe(toolName('stats', o.slug));
      else expect(o.availability).toContain('Not in the catalog');
    }
    expect(
      Object.values(TESTS)
        .map((t) => t.name)
        .filter((n) => !seen.has(n)),
    ).toEqual([]);
  });

  // Rows of the UCLA and GraphPad selection tables.
  const c = (outcome: string, groups: string, pairing = 'independent', shape = 'normal') =>
    run(formula, { goal: 'compare', outcome, groups, pairing, shape }).test;
  it.each([
    ['numeric', 'one', 'independent', 'One-sample t-test'],
    ['numeric', 'two', 'paired', 'Paired t-test'],
    ['numeric', 'many', 'independent', 'One-way ANOVA'],
    ['numeric', 'many', 'paired', 'Repeated-measures ANOVA'],
    ['ordinal', 'two', 'independent', 'Mann–Whitney U test'],
    ['ordinal', 'two', 'paired', 'Wilcoxon signed-rank test'],
    ['ordinal', 'many', 'independent', 'Kruskal–Wallis test'],
    ['ordinal', 'many', 'paired', 'Friedman test'],
    ['binary', 'one', 'independent', 'Exact binomial test'],
    ['category', 'one', 'independent', 'Chi-square goodness-of-fit test'],
    ['binary', 'two', 'paired', 'McNemar’s test'],
    ['binary', 'many', 'paired', 'Cochran’s Q test'],
    ['category', 'many', 'independent', 'Chi-square test of independence'],
    ['survival', 'two', 'independent', 'Log-rank test'],
  ])('compare %s %s %s', (o, g, p, want) => expect(c(o, g, p)).toBe(want));

  it.each([
    ['numeric', 'one', 'Simple linear regression'],
    ['numeric', 'several', 'Multiple linear regression'],
    ['numeric', 'factors', 'Two-way ANOVA'],
    ['numeric', 'mixed', 'Multiple regression with group indicators (ANCOVA)'],
    ['ordinal', 'factors', 'Ordinal logistic regression'],
    ['binary', 'one', 'Simple logistic regression'],
    ['survival', 'several', 'Cox proportional hazards regression'],
  ])('predict %s from %s', (outcome, predictors, want) =>
    expect(run(formula, { goal: 'predict', outcome, predictors }).test).toBe(want),
  );

  it('treats a mixed association the same either way round', () => {
    const x = run(formula, { goal: 'relate', outcome: 'binary', partner: 'numeric' });
    const y = run(formula, { goal: 'relate', outcome: 'numeric', partner: 'binary' });
    expect(x.test).toBe(y.test);
    expect(run(formula, { goal: 'relate', outcome: 'numeric', partner: 'several' }).slug).toBe(
      'correlation-matrix',
    );
  });

  it('ignores answers that do not apply', () => {
    expect(c('ordinal', 'two', 'independent', 'normal')).toBe(
      c('ordinal', 'two', 'independent', 'skewed'),
    );
    expect(c('numeric', 'one', 'paired')).toBe('One-sample t-test');
  });

  it('points to established tools that exist', () => {
    for (const slug of [
      'one-sample-t-test',
      'two-sample-t-test',
      'paired-t-test',
      'one-way-anova',
      'chi-square-test',
      'correlation',
      'linear-regression',
      'sample-size',
      'confidence-interval',
      'descriptive-statistics',
      'ab-test-significance',
      'outlier-detection',
    ])
      expect(existsSync(new URL(`../${slug}/formula.ts`, import.meta.url))).toBe(true);
  });

  it('names the settings a tool needs', () => {
    const rel = (outcome: string, shape = 'normal') =>
      run(formula, { goal: 'relate', outcome, shape, partner: 'several' });
    expect(rel('ordinal').setup).toContain('Spearman (ranks)');
    expect(rel('numeric', 'skewed').setup).toContain('Spearman (ranks)');
    expect(rel('numeric').setup).toContain('Pearson (linear)');
    const plan = (design: string, pairing = 'independent') =>
      run(formula, { goal: 'plan', outcome: 'numeric', design, pairing });
    expect(plan('two', 'paired').setup).toContain('Paired measurements');
    expect(plan('one').setup).toContain('One group');
    expect(plan('two').relatedSetup[0]).toContain('Average per visitor');
    const coin = run(formula, { goal: 'compare', outcome: 'binary', groups: 'one' });
    expect(coin.setup).toContain('Exact binomial');
    expect(coin.relatedSetup[0]).toContain('z test');
    const paired = run(formula, {
      goal: 'compare',
      outcome: 'numeric',
      groups: 'two',
      pairing: 'paired',
      shape: 'unsureSmall',
    });
    expect(paired.relatedSetup[0]).toContain('difference within each pair');
    expect(
      run(formula, { goal: 'predict', outcome: 'numeric', predictors: 'several', shape: 'skewed' })
        .relatedSetup[0],
    ).toContain('Spearman');
    const many = run(formula, { goal: 'relate', outcome: 'binary', partner: 'several' });
    expect(many.why).toContain('once per measurement');
    expect(many.related.map((r: any) => r.slug)).toContain('multiple-testing-correction');
  });

  it('gives setup for every tool whose settings depend on the path', () => {
    const multi = [
      'confidence-interval',
      'sample-size',
      'one-proportion-test',
      'inter-rater-agreement',
      'correlation-matrix',
      'power-analysis-means',
      'experiment-plan',
      'correlation',
      'chi-square-test',
      'two-sample-t-test',
    ];
    for (const t of Object.values(TESTS) as { slug: string | null; setup?: string }[])
      if (t.slug && multi.includes(t.slug)) expect(t.setup).toBeTruthy();
  });

  it('links tests the catalog can run under another name', () => {
    const mixed = run(formula, { goal: 'predict', outcome: 'numeric', predictors: 'mixed' });
    expect(mixed.slug).toBe('multiple-regression');
    expect(mixed.available).toBe(true);
    const one = run(formula, {
      goal: 'compare',
      outcome: 'numeric',
      groups: 'one',
      shape: 'skewed',
    });
    expect(one.related[0]).toMatchObject({ name: 'Sign test', slug: 'one-proportion-test' });
    expect(one.relatedSetup[0]).toContain('50%');
    const two = run(formula, {
      goal: 'compare',
      outcome: 'ordinal',
      groups: 'two',
      pairing: 'paired',
    });
    expect(two.relatedSetup[0]).toContain('tied pairs');
    expect(run(formula, { goal: 'describe', outcome: 'category' }).slug).toBe(
      'confidence-interval',
    );
    const factors = run(formula, { goal: 'predict', outcome: 'numeric', predictors: 'factors' });
    expect(factors.related[0].slug).toBe('multiple-regression');
  });

  it('refuses a missing answer', () => {
    expect(refusal(formula, {})).toBeTruthy();
    expect(refusal(formula, { goal: 'compare', outcome: 'numeric' })).toBeTruthy();
  });
});

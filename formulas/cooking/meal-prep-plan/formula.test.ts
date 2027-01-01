import { refusal, run } from 'formulast/test';
import { describe, expect, it } from 'vitest';
import formula from './formula';
import { kitchen, nameKey, pluralOf, readUnit } from './measure';

const one = [{ name: 'Dish', serves: 4, wanted: 4 }];
const list = (rows: [string, number, string?][], extra = {}) =>
  run(formula, {
    recipes: one,
    order: 'entered',
    ingredients: rows.map(([ingredient, quantity, unit = '']) => ({ ingredient, quantity, unit })),
    ...extra,
  });

describe('meal prep plan', () => {
  it('matches plurals and capitals', () => {
    for (const [a, b] of [
      ['Tomatoes', 'tomato'],
      ['  Bay   Leaves ', 'bay leaf'],
      ['Cherries', 'cherry'],
      ['Cookies', 'cookie'],
      ['Molasses', 'molasses'],
    ])
      expect(nameKey(a)).toBe(nameKey(b));
    expect(nameKey('molasses')).toBe('molasses');
    expect(pluralOf('bunch')).toBe('bunches');
  });

  it('reads kitchen abbreviations', () => {
    expect(readUnit('t').key).toBe('tsp');
    expect(readUnit('T').key).toBe('tbsp');
    expect(readUnit('Tbsp.').key).toBe('tbsp');
    expect(readUnit('fl. oz.').key).toBe('floz');
    expect(readUnit('Cloves').family).toBe(readUnit('clove').family);
    expect(readUnit('min').kind).toBe('count');
  });

  it('conserves amounts across units', () => {
    const o = list(
      [
        ['Stock', 1, 'gal'],
        ['Stock', 4, 'qt'],
        ['Stock', 8, 'pt'],
        ['Stock', 16, 'cups'],
        ['Stock', 128, 'fl oz'],
        ['Stock', 256, 'tbsp'],
        ['Stock', 768, 'tsp'],
        ['Beef', 16, 'oz'],
        ['Beef', 453.59237, 'g'],
        ['Eggs', 0.5, 'dozen'],
        ['egg', 2],
      ],
      { units: 'us' },
    );
    expect(o.totals[0].quantity).toBeCloseTo(7, 9);
    expect(o.totals[1].quantity).toBeCloseTo(2, 9);
    expect(o.totals[2].quantity).toBe(8);
    expect(o.merged).toBe(8);
  });

  it('writes kitchen fractions', () => {
    expect(kitchen(1.5)).toBe('1½');
    expect(kitchen(2 / 3)).toBe('⅔');
    expect(kitchen(1.999)).toBe('2');
    expect(kitchen(0.01)).toBe('0.01');
  });

  it('handles odd names and degenerate rows', () => {
    const o = list([
      ['__proto__', 1, '__proto__'],
      ['constructor', 2, 'constructor'],
      ['Nothing', 0, 'g'],
      ['Saffron', 1e-9, 'g'],
    ]);
    expect(o.items).toBe(3);
    expect(list([['Salt', 1, 'tsp']], { onHand: 'salt' }).items).toBe(0);
  });

  it('continues the recipe above on blank rows', () => {
    const o = run(formula, {
      recipes: [...one, { name: 'Other', serves: 1, wanted: 2 }],
      ingredients: [
        { recipe: 'Other', ingredient: 'A', quantity: 1 },
        { ingredient: 'B', quantity: 1 },
      ],
    });
    expect(o.scaled[1]).toMatchObject({ recipe: 'Other', quantity: 2 });
    expect(o.notes).toContain('Dish has no ingredients');
  });

  it('refuses impossible input', () => {
    const ingredients = [{ ingredient: 'A', quantity: 1 }];
    expect(refusal(formula, { recipes: [{ ...one[0], wanted: 0 }], ingredients })).toContain(
      'servings',
    );
    expect(
      refusal(formula, { recipes: [...one, { ...one[0], name: 'B' }], ingredients }),
    ).toContain('first ingredient');
    expect(refusal(formula, { recipes: [{ ...one[0], name: ' ' }], ingredients })).toContain(
      'name',
    );
    expect(
      refusal(formula, { recipes: one, ingredients: [{ ingredient: 'A', quantity: 0 }] }),
    ).toContain('quantity of 0');
  });
});

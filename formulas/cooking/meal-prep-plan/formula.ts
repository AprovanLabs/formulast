import { check, defineFormula, f, sum } from 'formulast';
import {
  amountText,
  bestUnit,
  countText,
  density,
  inUnit,
  type Kind,
  nameKey,
  pluralOf,
  readUnit,
  type System,
  tidy,
  type Unit,
  unitLabel,
} from './measure';

const recipeKey = (t: string) => tidy(t).toLowerCase();
const clean = (x: number) => Number(x.toPrecision(12));

interface Total {
  name: string;
  unit: Unit;
  amount: number;
  recipes: Set<string>;
}

const lines = (recipe: string, rows: [string, number, string?][]) =>
  rows.map(([ingredient, quantity, unit = ''], n) => ({
    recipe: n ? '' : recipe,
    ingredient,
    quantity,
    unit,
  }));

export default defineFormula({
  title: 'Meal prep plan',
  summary:
    'Scales several recipes to the servings you need and merges their ingredients into one shopping list.',
  about:
    'Each recipe is scaled by servings wanted ÷ servings it makes. Ingredients with the same name are added together across weights (g, kg, oz, lb) and across volumes (ml, L, tsp, tbsp, cups, pints, quarts, gallons), ignoring capitals and simple plurals. Cups, spoons, pints, and gallons are US measures, “oz” is weight, “t” is a teaspoon, and “T” a tablespoon. Any other unit, such as clove or can, is counted and merged only with the same unit. When a common staple like flour, rice, butter, or oil appears by both weight and volume, typical USDA weights per cup join the two; other mixes stay on separate lines. Scaling is linear, so taste and adjust seasoning in big batches.',
  tags: [
    'shopping list',
    'grocery list',
    'meal planning',
    'batch cooking',
    'scale multiple recipes',
    'combine ingredients',
    'how much should i buy',
    'meal prep',
    'servings',
  ],
  equation:
    'scale = servings wanted ÷ servings the recipe makes\ntotal = Σ quantity × scale, converted to one unit',
  sources: [
    {
      title: 'NIST Handbook 44, Appendix C: General Tables of Units of Measurement',
      url: 'https://www.nist.gov/pml/owm/nist-handbook-44-current-edition',
    },
    {
      title: 'USDA FoodData Central, SR Legacy household measures',
      url: 'https://fdc.nal.usda.gov/',
    },
  ],
  steps: [
    {
      title: 'Recipes',
      help: 'List what you plan to cook and how many servings you need of each.',
      inputs: ['recipes', 'wholeBatches'],
      outputs: ['servings'],
    },
    {
      title: 'Ingredients',
      help: 'Enter each ingredient as the original recipe gives it. You can paste rows from a spreadsheet.',
      inputs: ['ingredients'],
      outputs: ['items'],
    },
    { title: 'Shopping list', inputs: ['units', 'onHand', 'roundUp', 'bridge', 'order'] },
  ],
  inputs: {
    recipes: f.table({
      label: 'Recipes',
      min: 1,
      max: 20,
      columns: {
        name: f.text({ label: 'Recipe', maxLength: 50 }),
        serves: f.number({ label: 'Recipe serves', min: 0.25, max: 1000 }),
        wanted: f.number({ label: 'Servings wanted', min: 0, max: 1000 }),
      },
    }),
    wholeBatches: f.boolean({
      label: 'Cook whole batches only',
      default: false,
      help: 'Rounds each recipe up to a whole number of batches.',
    }),
    ingredients: f.table({
      label: 'Ingredients',
      min: 1,
      max: 200,
      columns: {
        recipe: f.text({
          label: 'Recipe',
          maxLength: 50,
          default: '',
          help: 'A name or row number from your recipes. Blank continues the recipe above.',
        }),
        ingredient: f.text({ label: 'Ingredient', maxLength: 60 }),
        quantity: f.number({ label: 'Quantity', min: 0, max: 100000 }),
        unit: f.text({
          label: 'Unit',
          maxLength: 20,
          default: '',
          help: 'g, kg, oz, lb, ml, L, tsp, tbsp, cup, or a count such as can. Blank means pieces.',
        }),
      },
    }),
    units: f.choice({
      label: 'Show totals in',
      options: { auto: 'The units each was first given in', metric: 'Metric', us: 'US' },
      default: 'auto',
    }),
    onHand: f.text({
      label: 'Already in the pantry',
      maxLength: 1000,
      default: '',
      help: 'Ingredients to leave off the list, separated by commas.',
    }),
    roundUp: f.boolean({
      label: 'Round counted items up',
      default: true,
      help: 'Buy 3 onions when the recipes need 2½.',
    }),
    bridge: f.boolean({
      label: 'Join weight and volume for staples',
      default: true,
      advanced: true,
    }),
    order: f.choice({
      label: 'Order',
      options: { alpha: 'A to Z', entered: 'As entered' },
      default: 'alpha',
      advanced: true,
    }),
  },
  outputs: {
    items: f.integer({ label: 'Items to buy' }),
    servings: f.number({ label: 'Servings made' }),
    merged: f.integer({
      label: 'Lines merged',
      help: 'How many ingredient lines were folded into another.',
    }),
    notes: f.optional(f.text({ label: 'Notes', multiline: true, maxLength: 10000 })),
    shopping: f.table({
      label: 'Shopping list',
      columns: {
        ingredient: f.text({ label: 'Ingredient' }),
        amount: f.text({ label: 'Amount' }),
        usedIn: f.text({ label: 'Used in' }),
      },
    }),
    batches: f.table({
      label: 'Batches',
      columns: {
        recipe: f.text({ label: 'Recipe' }),
        scale: f.number({ label: 'Scale', unit: '×', decimals: 2 }),
        servings: f.number({ label: 'Servings' }),
      },
    }),
    checklist: f.code({ label: 'Shopping list to copy', syntax: 'md', maxLength: 50000 }),
    totals: f.hidden(
      f.table({
        label: 'Shopping list totals',
        columns: {
          ingredient: f.text({ label: 'Ingredient' }),
          quantity: f.number({ label: 'Quantity' }),
          unit: f.text({ label: 'Unit' }),
          needed: f.number({ label: 'Quantity before rounding up' }),
          kind: f.choice({
            label: 'Measured by',
            options: { mass: 'Weight', volume: 'Volume', count: 'Count' },
          }),
        },
      }),
    ),
    scaled: f.hidden(
      f.table({
        label: 'Scaled ingredients by recipe',
        columns: {
          recipe: f.text({ label: 'Recipe' }),
          ingredient: f.text({ label: 'Ingredient' }),
          quantity: f.number({ label: 'Quantity' }),
          unit: f.text({ label: 'Unit' }),
        },
      }),
    ),
    skipped: f.hidden(f.list({ label: 'Left off the list', of: f.text({ label: 'Ingredient' }) })),
  },
  compute: (i) => {
    const recipes = i.recipes.map((r) => {
      const name = tidy(r.name);
      check(name, 'Give every recipe a name.', 'recipes');
      const exact = r.wanted / r.serves;
      const scale = i.wholeBatches ? Math.ceil(exact - 1e-9) : exact;
      return { name, scale, servings: i.wholeBatches ? scale * r.serves : r.wanted, lines: 0 };
    });
    const byName = new Map<string, number>();
    recipes.forEach((r, n) => {
      check(
        !byName.has(recipeKey(r.name)),
        `Two recipes are named “${r.name}”. Rename one.`,
        'recipes',
      );
      byName.set(recipeKey(r.name), n);
    });
    check(
      recipes.some((r) => r.scale > 0),
      'Ask for at least some servings of one recipe.',
      'recipes',
    );

    const groups = new Map<string, Map<string, Total>>();
    const scaled: { recipe: string; ingredient: string; quantity: number; unit: string }[] = [];
    let current = recipes.length === 1 ? 0 : -1;
    i.ingredients.forEach((row, n) => {
      const ref = recipeKey(row.recipe);
      if (ref) {
        let at = byName.get(ref);
        if (at === undefined && /^\d{1,2}$/.test(ref) && +ref >= 1 && +ref <= recipes.length)
          at = +ref - 1;
        check(
          at !== undefined,
          `Row ${n + 1} names the recipe “${tidy(row.recipe)}”, which isn’t in your list of recipes.`,
          'ingredients',
        );
        current = at;
      }
      check(current >= 0, 'Say which recipe the first ingredient belongs to.', 'ingredients');
      const name = tidy(row.ingredient);
      check(name, `Row ${n + 1} needs an ingredient name.`, 'ingredients');
      const r = recipes[current];
      r.lines++;
      const q = row.quantity * r.scale;
      if (!(q > 0)) return;
      scaled.push({ recipe: r.name, ingredient: name, quantity: clean(q), unit: tidy(row.unit) });
      const unit = readUnit(row.unit);
      const key = nameKey(name);
      let fams = groups.get(key);
      if (!fams) {
        fams = new Map();
        groups.set(key, fams);
      }
      let t = fams.get(unit.family);
      if (!t) {
        t = { name, unit, amount: 0, recipes: new Set() };
        fams.set(unit.family, t);
      }
      t.amount += q * unit.size;
      t.recipes.add(r.name);
    });
    check(
      scaled.length,
      'Every ingredient for the recipes you are cooking has a quantity of 0.',
      'ingredients',
    );

    const pantry = new Set(
      i.onHand
        .split(/[,;\n]/)
        .map((s) => tidy(s))
        .filter(Boolean)
        .map(nameKey),
    );
    const notes: string[] = [];
    for (const r of recipes)
      if (r.scale > 0 && !r.lines) notes.push(`${r.name} has no ingredients yet.`);
    const skipped: string[] = [];
    const joined: string[] = [];
    const split: string[] = [];
    const all: Total[] = [];
    let kept = 0;
    for (const [key, fams] of groups) {
      const list = [...fams.values()];
      const name = list[0].name;
      if (pantry.has(key)) {
        skipped.push(name);
        continue;
      }
      const mass = fams.get('mass');
      const vol = fams.get('volume');
      const d = i.bridge && mass && vol ? density(key) : null;
      if (mass && vol && d) {
        const [into, from] = list.indexOf(mass) < list.indexOf(vol) ? [mass, vol] : [vol, mass];
        into.amount += into === mass ? from.amount * d : from.amount / d;
        for (const r of from.recipes) into.recipes.add(r);
        list.splice(list.indexOf(from), 1);
        joined.push(name);
      }
      if (list.length > 1) split.push(name);
      for (const t of list) all.push({ ...t, name });
    }
    for (const s of scaled) if (!pantry.has(nameKey(s.ingredient))) kept++;
    if (joined.length)
      notes.push(`Weight and volume joined by typical density: ${joined.join(', ')}.`);
    if (split.length)
      notes.push(`Listed more than once because the units don’t convert: ${split.join(', ')}.`);
    if (skipped.length) notes.push(`Left off as already on hand: ${skipped.join(', ')}.`);

    if (i.order === 'alpha')
      all.sort((a, b) => {
        const [x, y] = [a.name.toLowerCase(), b.name.toLowerCase()];
        return x < y ? -1 : x > y ? 1 : 0;
      });

    const rows = all.map((t) => {
      const usedIn = [...t.recipes].join(', ');
      if (t.unit.kind === 'count') {
        const needed = clean(t.amount);
        const quantity = i.roundUp ? Math.ceil(needed - 1e-9) : needed;
        const label = t.unit.label;
        return {
          ingredient: t.name,
          amount: countText(quantity, label),
          usedIn,
          quantity,
          unit: quantity > 1 ? pluralOf(label) : label,
          needed,
          kind: 'count' as const,
        };
      }
      const kind: Kind = t.unit.kind;
      const system: System = i.units === 'auto' ? t.unit.system : i.units;
      const u = bestUnit(kind, system, t.amount);
      const quantity = clean(inUnit(t.amount, u));
      return {
        ingredient: t.name,
        amount: amountText(quantity, u),
        usedIn,
        quantity,
        unit: unitLabel(u, quantity),
        needed: quantity,
        kind,
      };
    });

    let text = notes.join('\n');
    if (text.length > 10000) text = `${text.slice(0, 9990)}…`;
    return {
      items: rows.length,
      servings: clean(sum(recipes.map((r) => r.servings))),
      merged: kept - rows.length,
      notes: text || null,
      shopping: rows.map(({ ingredient, amount, usedIn }) => ({ ingredient, amount, usedIn })),
      batches: recipes
        .filter((r) => r.scale > 0)
        .map((r) => ({ recipe: r.name, scale: clean(r.scale), servings: clean(r.servings) })),
      checklist: rows.map((r) => `- [ ] ${r.ingredient}: ${r.amount}`).join('\n'),
      totals: rows.map(({ ingredient, quantity, unit, needed, kind }) => ({
        ingredient,
        quantity,
        unit,
        needed,
        kind,
      })),
      scaled,
      skipped,
    };
  },
  checks: {
    'One total per item': (o) => o.items === o.shopping.length && o.items === o.totals.length,
    'Nothing is lost in merging': (o) => o.merged >= 0 && o.merged + o.items <= o.scaled.length,
    'Buying covers the need': (o) => o.totals.every((t) => t.quantity >= t.needed - 1e-6),
  },
  probes: [
    {
      recipes: Array.from({ length: 20 }, (_, n) => ({
        name: `Recipe number ${n} with a rather long name here`,
        serves: 3,
        wanted: 7,
      })),
      ingredients: Array.from({ length: 200 }, (_, n) => ({
        recipe: String((n % 20) + 1),
        ingredient: `Ingredient ${n % 100} ${'x'.repeat(40)}`,
        quantity: 1.37,
        unit: ['g', 'cup', 'can', 'tbsp', 'lb'][n % 5],
      })),
    },
  ],
  examples: [
    {
      title: 'Weeknight prep for two',
      inputs: {
        recipes: [
          { name: 'Burrito bowls', serves: 4, wanted: 6 },
          { name: 'Black bean chili', serves: 6, wanted: 6 },
          { name: 'Overnight oats', serves: 2, wanted: 5 },
        ],
        ingredients: [
          ...lines('Burrito bowls', [
            ['Chicken breast', 1.5, 'lb'],
            ['Rice', 1.5, 'cups'],
            ['Black beans', 1, 'can'],
            ['Onion', 1],
            ['Garlic', 3, 'cloves'],
            ['Olive oil', 2, 'tbsp'],
          ]),
          ...lines('Black bean chili', [
            ['Black beans', 3, 'cans'],
            ['Onions', 2],
            ['Garlic', 4, 'cloves'],
            ['Olive oil', 1, 'tbsp'],
            ['Rice', 200, 'g'],
          ]),
          ...lines('Overnight oats', [
            ['Rolled oats', 1, 'cup'],
            ['Milk', 250, 'ml'],
            ['Greek yogurt', 120, 'g'],
          ]),
        ],
      },
      outputs: {
        items: 9,
        servings: 17,
        merged: 5,
        totals: [
          { ingredient: 'Black beans', quantity: 5, needed: 4.5 },
          { ingredient: 'Chicken breast', quantity: 2.25, unit: 'lb' },
          { ingredient: 'Garlic', quantity: 9, needed: 8.5 },
          { ingredient: 'Greek yogurt', quantity: 300, unit: 'g' },
          { ingredient: 'Milk', quantity: 625, unit: 'ml' },
          { ingredient: 'Olive oil', quantity: 0.25, unit: 'cup' },
          { ingredient: 'Onion', quantity: 4, needed: 3.5 },
          { ingredient: 'Rice', quantity: 3.33108, unit: 'cups' },
          { ingredient: 'Rolled oats', quantity: 2.5, unit: 'cups' },
        ],
      },
      tolerance: 0.00001,
    },
    {
      title: 'Weekend baking in whole batches',
      inputs: {
        recipes: [
          { name: 'Pancakes', serves: 4, wanted: 6 },
          { name: 'Muffins', serves: 12, wanted: 12 },
        ],
        wholeBatches: true,
        ingredients: [
          ...lines('1', [
            ['Flour', 250, 'g'],
            ['Butter', 50, 'g'],
            ['Milk', 300, 'ml'],
            ['Eggs', 2],
            ['Salt', 0.5, 'tsp'],
          ]),
          ...lines('2', [
            ['Flour', 2, 'cups'],
            ['Butter', 8, 'T'],
            ['Milk', 1, 'cup'],
            ['Egg', 1],
            ['Salt', 3, 'g'],
          ]),
        ],
        units: 'metric',
        onHand: 'salt, water',
        order: 'entered',
      },
      // Pancakes double. 2 cups flour = 250 g, 8 tbsp butter = 113.5 g, 1 cup = 236.588 ml.
      outputs: {
        items: 4,
        servings: 20,
        merged: 4,
        skipped: ['Salt'],
        totals: [
          { ingredient: 'Flour', quantity: 750, unit: 'g' },
          { ingredient: 'Butter', quantity: 213.5, unit: 'g' },
          { ingredient: 'Milk', quantity: 836.588, unit: 'ml' },
          { ingredient: 'Eggs', quantity: 5 },
        ],
      },
      tolerance: 0.001,
    },
    {
      title: 'Metric soup shown in US units',
      inputs: {
        recipes: [{ name: 'Potato soup', serves: 8, wanted: 8 }],
        ingredients: lines('', [
          ['Potatoes', 1.5, 'kg'],
          ['Stock', 2, 'l'],
          ['Cream', 300, 'ml'],
          ['Thyme', 5, 'ml'],
          ['Leek', 1.5],
        ]),
        units: 'us',
        roundUp: false,
        order: 'entered',
      },
      outputs: {
        totals: [
          { quantity: 3.30693, unit: 'lb' },
          { quantity: 2.11338, unit: 'quarts' },
          { quantity: 1.26803, unit: 'cups' },
          { quantity: 1.01442, unit: 'tsp' },
          { quantity: 1.5 },
        ],
      },
      tolerance: 0.00001,
    },
    {
      title: 'Keeping grams and cups apart',
      inputs: {
        recipes: [
          { name: 'Risotto', serves: 4, wanted: 2 },
          { name: 'Fried rice', serves: 2, wanted: 3 },
          { name: 'Salad', serves: 4, wanted: 0 },
        ],
        ingredients: [
          ...lines('risotto', [
            ['Rice', 400, 'g'],
            ['Onion', 100, 'g'],
          ]),
          ...lines('Fried rice', [
            ['Rice', 1, 'cup'],
            ['Onion', 0.5],
          ]),
          ...lines('Salad', [['Lettuce', 1]]),
        ],
        bridge: false,
        order: 'entered',
      },
      outputs: {
        items: 4,
        servings: 5,
        merged: 0,
        totals: [
          { quantity: 200, unit: 'g' },
          { quantity: 1.5, unit: 'cups' },
          { quantity: 50, unit: 'g' },
          { quantity: 1, needed: 0.75 },
        ],
      },
    },
  ],
  refusals: [
    {
      inputs: {
        recipes: [{ name: 'Soup', serves: 4, wanted: 4 }],
        ingredients: lines('Stew', [['Carrot', 2]]),
      },
      message: 'isn’t in your list',
    },
    {
      inputs: {
        recipes: [
          { name: 'Soup', serves: 4, wanted: 4 },
          { name: 'soup', serves: 2, wanted: 2 },
        ],
        ingredients: lines('Soup', [['Carrot', 2]]),
      },
      message: 'Two recipes',
    },
  ],
});
